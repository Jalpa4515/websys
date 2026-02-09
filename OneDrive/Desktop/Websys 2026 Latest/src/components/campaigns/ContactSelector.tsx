import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Checkbox } from '@/components/ui/checkbox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Search, Users, Filter, Check } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { usePhoneNumber } from '@/contexts/PhoneNumberContext';

interface Contact {
  id: string;
  name: string;
  phone_number: string;
  category: string | null;
  label: string | null;
  lead_id: string | null;
}

interface ContactSelectorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (contactIds: string[]) => void;
  excludeContactIds?: string[];
}

export function ContactSelector({ open, onOpenChange, onSelect, excludeContactIds = [] }: ContactSelectorProps) {
  const { selectedPhoneNumberId } = usePhoneNumber();
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterLabel, setFilterLabel] = useState('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Fetch contacts
  const { data: contacts = [], isLoading } = useQuery({
    queryKey: ['contacts-for-campaign', selectedPhoneNumberId],
    queryFn: async () => {
      let query = supabase
        .from('contacts')
        .select('id, name, phone_number, category, label, lead_id')
        .order('name');
      
      if (selectedPhoneNumberId) {
        query = query.eq('phone_number_id', selectedPhoneNumberId);
      }
      
      const { data, error } = await query;
      if (error) throw error;
      return data as Contact[];
    },
  });

  // Get unique categories and labels
  const categories = [...new Set(contacts.filter(c => c.category).map(c => c.category!))];
  const labels = [...new Set(contacts.filter(c => c.label).map(c => c.label!))];

  // Filter contacts
  const filteredContacts = contacts.filter(c => {
    // Exclude already enrolled contacts
    if (excludeContactIds.includes(c.id)) return false;
    
    const matchesSearch = search === '' ||
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.phone_number.includes(search);
    const matchesCategory = filterCategory === 'all' || c.category === filterCategory;
    const matchesLabel = filterLabel === 'all' || c.label === filterLabel;
    return matchesSearch && matchesCategory && matchesLabel;
  });

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredContacts.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredContacts.map(c => c.id));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const handleConfirm = () => {
    onSelect(selectedIds);
    setSelectedIds([]);
    setSearch('');
    setFilterCategory('all');
    setFilterLabel('all');
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[80vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" />
            Select Contacts for Campaign
          </DialogTitle>
          <DialogDescription>
            Choose contacts to enroll in this campaign
          </DialogDescription>
        </DialogHeader>
        
        <div className="flex-1 overflow-hidden flex flex-col space-y-4">
          {/* Filters */}
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search contacts..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            
            {categories.length > 0 && (
              <Select value={filterCategory} onValueChange={setFilterCategory}>
                <SelectTrigger className="w-full md:w-[150px]">
                  <Filter className="w-4 h-4 mr-2" />
                  <SelectValue placeholder="Category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {categories.map((cat) => (
                    <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            
            {labels.length > 0 && (
              <Select value={filterLabel} onValueChange={setFilterLabel}>
                <SelectTrigger className="w-full md:w-[150px]">
                  <SelectValue placeholder="Label" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Labels</SelectItem>
                  {labels.map((lbl) => (
                    <SelectItem key={lbl} value={lbl}>{lbl}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {/* Selected Count */}
          {selectedIds.length > 0 && (
            <div className="flex items-center gap-2 p-2 bg-primary/10 rounded-lg">
              <Check className="w-4 h-4 text-primary" />
              <span className="text-sm font-medium">{selectedIds.length} contacts selected</span>
              <Button variant="ghost" size="sm" onClick={() => setSelectedIds([])}>
                Clear
              </Button>
            </div>
          )}

          {/* Contacts List */}
          <ScrollArea className="flex-1 max-h-[350px] border rounded-lg">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[40px]">
                    <Checkbox
                      checked={selectedIds.length === filteredContacts.length && filteredContacts.length > 0}
                      onCheckedChange={toggleSelectAll}
                    />
                  </TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Label</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredContacts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                      No contacts found
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredContacts.map((contact) => (
                    <TableRow 
                      key={contact.id} 
                      className="cursor-pointer"
                      onClick={() => toggleSelect(contact.id)}
                    >
                      <TableCell>
                        <Checkbox
                          checked={selectedIds.includes(contact.id)}
                          onCheckedChange={() => toggleSelect(contact.id)}
                          onClick={(e) => e.stopPropagation()}
                        />
                      </TableCell>
                      <TableCell className="font-medium">{contact.name}</TableCell>
                      <TableCell>{contact.phone_number}</TableCell>
                      <TableCell>
                        {contact.category ? (
                          <Badge variant="secondary">{contact.category}</Badge>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {contact.label ? (
                          <Badge variant="outline">{contact.label}</Badge>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </ScrollArea>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleConfirm} disabled={selectedIds.length === 0}>
            Add {selectedIds.length} Contacts
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

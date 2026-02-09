import { useState, useRef } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Contact2, Plus, Loader2, Trash2, Search, Users, Upload, Tag, Filter, Download, UserPlus } from 'lucide-react';
import { format } from 'date-fns';
import { usePhoneNumber } from '@/contexts/PhoneNumberContext';

interface Contact {
  id: string;
  name: string;
  phone_number: string;
  source: string;
  category: string | null;
  label: string | null;
  lead_id: string | null;
  created_at: string;
}

interface Category {
  id: string;
  template_category: string | null;
}

export function ContactsPage() {
  const { toast } = useToast();
  const { selectedPhoneNumberId } = usePhoneNumber();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterLabel, setFilterLabel] = useState('all');
  const [filterSource, setFilterSource] = useState('all');
  const [selectedContacts, setSelectedContacts] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Form state for new contact
  const [name, setName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [category, setCategory] = useState('');
  const [label, setLabel] = useState('');

  // Fetch contacts - filtered by phone number for isolation
  const { data: contacts = [], isLoading } = useQuery({
    queryKey: ['contacts', selectedPhoneNumberId],
    queryFn: async () => {
      let query = supabase
        .from('contacts')
        .select('*')
        .order('created_at', { ascending: false });
      
      // Filter by selected phone number for isolation
      if (selectedPhoneNumberId) {
        query = query.eq('phone_number_id', selectedPhoneNumberId);
      }
      
      const { data, error } = await query;
      if (error) throw error;
      return data as Contact[];
    },
  });

  // Fetch categories from chatbot_settings
  const { data: categories = [] } = useQuery({
    queryKey: ['agent-categories'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('chatbot_settings')
        .select('id, template_category')
        .not('template_category', 'is', null);
      
      if (error) throw error;
      return data as Category[];
    },
  });

  // Get unique labels from contacts
  const uniqueLabels = [...new Set(contacts.filter(c => c.label).map(c => c.label!))];

  // Filtered contacts based on search and filters
  const filteredContacts = contacts.filter(c => {
    const matchesSearch = search === '' ||
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.phone_number.includes(search);
    const matchesCategory = filterCategory === 'all' || c.category === filterCategory;
    const matchesLabel = filterLabel === 'all' || c.label === filterLabel;
    const matchesSource = filterSource === 'all' || c.source === filterSource;
    return matchesSearch && matchesCategory && matchesLabel && matchesSource;
  });

  // Create contact mutation
  const createMutation = useMutation({
    mutationFn: async (data: { name: string; phone_number: string; category: string | null; label: string | null }) => {
      // Normalize phone number (remove non-digits, add + if needed)
      const normalized = data.phone_number.replace(/\D/g, '');
      const formattedPhone = normalized.startsWith('+') ? normalized : `+${normalized}`;
      
      // Check for duplicate
      const { data: existing } = await supabase
        .from('contacts')
        .select('id')
        .eq('phone_number', formattedPhone)
        .eq('phone_number_id', selectedPhoneNumberId || '')
        .single();
      
      if (existing) {
        throw new Error('Contact with this phone number already exists');
      }
      
      const { error } = await supabase
        .from('contacts')
        .insert({
          name: data.name,
          phone_number: formattedPhone,
          category: data.category || null,
          label: data.label || null,
          source: 'manual',
          phone_number_id: selectedPhoneNumberId || '',
        });
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
      toast({ title: 'Contact added!' });
      setDialogOpen(false);
      resetForm();
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to add contact',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  // Bulk upload mutation
  const bulkUploadMutation = useMutation({
    mutationFn: async (rows: { name: string; phone_number: string; category?: string; label?: string }[]) => {
      if (!selectedPhoneNumberId) throw new Error('Please select a phone number first');
      
      const formattedContacts = rows.map(row => {
        const normalized = row.phone_number.replace(/\D/g, '');
        return {
          name: row.name.trim(),
          phone_number: normalized.startsWith('+') ? normalized : `+${normalized}`,
          category: row.category?.trim() || null,
          label: row.label?.trim() || null,
          source: 'import',
          phone_number_id: selectedPhoneNumberId,
        };
      });
      
      // Filter out duplicates
      const existingPhones = contacts.map(c => c.phone_number);
      const newContacts = formattedContacts.filter(c => !existingPhones.includes(c.phone_number));
      
      if (newContacts.length === 0) {
        throw new Error('All contacts already exist');
      }
      
      const { error } = await supabase.from('contacts').insert(newContacts);
      if (error) throw error;
      
      return { imported: newContacts.length, skipped: formattedContacts.length - newContacts.length };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
      toast({ 
        title: 'Contacts imported!',
        description: `Imported ${result.imported} contacts, skipped ${result.skipped} duplicates`
      });
      setUploadDialogOpen(false);
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to import contacts',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  // Delete contact mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('contacts').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
      toast({ title: 'Contact deleted!' });
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to delete contact',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  // Bulk delete mutation
  const bulkDeleteMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await supabase.from('contacts').delete().in('id', ids);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
      setSelectedContacts([]);
      toast({ title: 'Contacts deleted!' });
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to delete contacts',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const resetForm = () => {
    setName('');
    setPhoneNumber('');
    setCategory('');
    setLabel('');
  };

  const handleSubmit = () => {
    if (!name.trim() || !phoneNumber.trim()) {
      toast({ title: 'Name and phone number are required', variant: 'destructive' });
      return;
    }
    createMutation.mutate({
      name: name.trim(),
      phone_number: phoneNumber.trim(),
      category: category || null,
      label: label || null,
    });
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target?.result as string;
      
      // Parse CSV
      const lines = content.split('\n').filter(line => line.trim());
      if (lines.length < 2) {
        toast({ title: 'Invalid CSV file', variant: 'destructive' });
        return;
      }
      
      const headers = lines[0].toLowerCase().split(',').map(h => h.trim());
      const nameIdx = headers.findIndex(h => h.includes('name'));
      const phoneIdx = headers.findIndex(h => h.includes('phone') || h.includes('number') || h.includes('mobile'));
      const categoryIdx = headers.findIndex(h => h.includes('category'));
      const labelIdx = headers.findIndex(h => h.includes('label') || h.includes('tag'));
      
      if (nameIdx === -1 || phoneIdx === -1) {
        toast({ title: 'CSV must have "name" and "phone" columns', variant: 'destructive' });
        return;
      }
      
      const rows = lines.slice(1).map(line => {
        const cols = line.split(',').map(c => c.trim().replace(/^"|"$/g, ''));
        return {
          name: cols[nameIdx] || '',
          phone_number: cols[phoneIdx] || '',
          category: categoryIdx >= 0 ? cols[categoryIdx] : undefined,
          label: labelIdx >= 0 ? cols[labelIdx] : undefined,
        };
      }).filter(row => row.name && row.phone_number);
      
      if (rows.length === 0) {
        toast({ title: 'No valid contacts found in CSV', variant: 'destructive' });
        return;
      }
      
      bulkUploadMutation.mutate(rows);
    };
    
    reader.readAsText(file);
    
    // Reset input
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const downloadTemplate = () => {
    const csv = 'name,phone_number,category,label\nJohn Doe,+919876543210,Real Estate,VIP\nJane Smith,+918765432109,Insurance,';
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'contacts_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const toggleSelectAll = () => {
    if (selectedContacts.length === filteredContacts.length) {
      setSelectedContacts([]);
    } else {
      setSelectedContacts(filteredContacts.map(c => c.id));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedContacts(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const manualContacts = contacts.filter(c => c.source === 'manual').length;
  const importedContacts = contacts.filter(c => c.source === 'import').length;
  const leadContacts = contacts.filter(c => c.source === 'lead').length;

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total Contacts</p>
                <p className="text-2xl font-bold">{contacts.length}</p>
                <p className="text-xs text-muted-foreground">All contacts</p>
              </div>
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                <Users className="w-5 h-5 text-primary" />
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Categories</p>
                <p className="text-2xl font-bold">{categories.length}</p>
                <p className="text-xs text-muted-foreground">Active categories</p>
              </div>
              <div className="w-10 h-10 rounded-full bg-accent/10 flex items-center justify-center">
                <Users className="w-5 h-5 text-accent" />
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Labels</p>
                <p className="text-2xl font-bold">{uniqueLabels.length}</p>
                <p className="text-xs text-muted-foreground">Custom labels</p>
              </div>
              <div className="w-10 h-10 rounded-full bg-status-new/10 flex items-center justify-center">
                <Tag className="w-5 h-5 text-status-new" />
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Sources</p>
                <p className="text-2xl font-bold">3</p>
                <p className="text-xs text-muted-foreground">Manual, Import, Lead</p>
              </div>
              <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center">
                <Contact2 className="w-5 h-5 text-muted-foreground" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Content */}
      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <Contact2 className="w-5 h-5 text-primary" />
              </div>
              <div>
                <CardTitle>Contacts</CardTitle>
                <CardDescription>
                  Manage contacts for campaigns and messaging
                </CardDescription>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {/* Bulk Upload */}
              <Dialog open={uploadDialogOpen} onOpenChange={setUploadDialogOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline">
                    <Upload className="w-4 h-4 mr-2" />
                    Bulk Upload
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Bulk Upload Contacts</DialogTitle>
                    <DialogDescription>
                      Upload a CSV file with contacts. Required columns: name, phone_number
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 pt-4">
                    <div className="border-2 border-dashed rounded-lg p-8 text-center">
                      <Upload className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
                      <p className="text-sm text-muted-foreground mb-4">
                        Drag & drop or click to upload CSV
                      </p>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".csv"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                      <Button 
                        variant="outline" 
                        onClick={() => fileInputRef.current?.click()}
                        disabled={bulkUploadMutation.isPending}
                      >
                        {bulkUploadMutation.isPending ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            Uploading...
                          </>
                        ) : (
                          'Select CSV File'
                        )}
                      </Button>
                    </div>
                    <Button variant="link" onClick={downloadTemplate} className="w-full">
                      <Download className="w-4 h-4 mr-2" />
                      Download Template CSV
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>

              {/* Add Contact */}
              <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogTrigger asChild>
                  <Button>
                    <UserPlus className="w-4 h-4 mr-2" />
                    Add Contact
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Add New Contact</DialogTitle>
                    <DialogDescription>
                      Add a contact manually for messaging and campaigns.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 pt-4">
                    <div className="space-y-2">
                      <Label htmlFor="contact-name">Name *</Label>
                      <Input
                        id="contact-name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Contact name"
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="contact-phone">Phone Number *</Label>
                      <Input
                        id="contact-phone"
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        placeholder="+919876543210"
                      />
                      <p className="text-xs text-muted-foreground">
                        Include country code (e.g., +91 for India)
                      </p>
                    </div>
                    
                    <div className="space-y-2">
                      <Label>Category</Label>
                      <Select value={category} onValueChange={setCategory}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select category" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">No category</SelectItem>
                          {categories.map((cat) => (
                            <SelectItem key={cat.id} value={cat.template_category!}>
                              {cat.template_category}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="contact-label">Label (Optional)</Label>
                      <Input
                        id="contact-label"
                        value={label}
                        onChange={(e) => setLabel(e.target.value)}
                        placeholder="e.g., VIP, Hot Lead"
                      />
                    </div>
                  </div>
                  <DialogFooter className="mt-6">
                    <Button variant="outline" onClick={() => setDialogOpen(false)}>
                      Cancel
                    </Button>
                    <Button onClick={handleSubmit} disabled={createMutation.isPending}>
                      {createMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                      Add Contact
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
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
            
            <Select value={filterSource} onValueChange={setFilterSource}>
              <SelectTrigger className="w-full md:w-[150px]">
                <Filter className="w-4 h-4 mr-2" />
                <SelectValue placeholder="Source" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Sources</SelectItem>
                <SelectItem value="manual">Manual</SelectItem>
                <SelectItem value="import">Import</SelectItem>
                <SelectItem value="lead">Lead</SelectItem>
              </SelectContent>
            </Select>
            
            {categories.length > 0 && (
              <Select value={filterCategory} onValueChange={setFilterCategory}>
                <SelectTrigger className="w-full md:w-[150px]">
                  <SelectValue placeholder="Category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {categories.map((cat) => (
                    <SelectItem key={cat.id} value={cat.template_category!}>
                      {cat.template_category}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            
            {uniqueLabels.length > 0 && (
              <Select value={filterLabel} onValueChange={setFilterLabel}>
                <SelectTrigger className="w-full md:w-[150px]">
                  <SelectValue placeholder="Label" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Labels</SelectItem>
                  {uniqueLabels.map((lbl) => (
                    <SelectItem key={lbl} value={lbl}>
                      {lbl}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {/* Bulk Actions */}
          {selectedContacts.length > 0 && (
            <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg">
              <span className="text-sm font-medium">
                {selectedContacts.length} selected
              </span>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="destructive" size="sm">
                    <Trash2 className="w-4 h-4 mr-2" />
                    Delete Selected
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete {selectedContacts.length} Contacts</AlertDialogTitle>
                    <AlertDialogDescription>
                      This action cannot be undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={() => bulkDeleteMutation.mutate(selectedContacts)}
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      Delete
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
              <Button variant="ghost" size="sm" onClick={() => setSelectedContacts([])}>
                Clear Selection
              </Button>
            </div>
          )}

          {/* Stats Summary */}
          <div className="flex items-center gap-4 text-sm">
            <span className="text-muted-foreground">
              <Users className="w-4 h-4 inline mr-1" />
              {filteredContacts.length} contacts
            </span>
            <Badge variant="secondary">{manualContacts} manual</Badge>
            <Badge variant="outline">{importedContacts} imported</Badge>
            <Badge variant="outline">{leadContacts} from leads</Badge>
          </div>

          {/* Contacts Table */}
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
            </div>
          ) : filteredContacts.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Contact2 className="w-16 h-16 mx-auto mb-4 opacity-30" />
              <p className="text-lg font-medium">No contacts found</p>
              <p className="text-sm">Get started by adding your first contact</p>
              <Button onClick={() => setDialogOpen(true)} className="mt-4">
                <UserPlus className="w-4 h-4 mr-2" />
                Add Your First Contact
              </Button>
            </div>
          ) : (
            <ScrollArea className="h-[450px]">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[40px]">
                      <Checkbox
                        checked={selectedContacts.length === filteredContacts.length && filteredContacts.length > 0}
                        onCheckedChange={toggleSelectAll}
                      />
                    </TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Label</TableHead>
                    <TableHead>Source</TableHead>
                    <TableHead>Added</TableHead>
                    <TableHead className="w-[60px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredContacts.map((contact) => (
                    <TableRow key={contact.id}>
                      <TableCell>
                        <Checkbox
                          checked={selectedContacts.includes(contact.id)}
                          onCheckedChange={() => toggleSelect(contact.id)}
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
                      <TableCell>
                        <Badge variant={contact.source === 'manual' ? 'default' : contact.source === 'import' ? 'secondary' : 'outline'}>
                          {contact.source}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {format(new Date(contact.created_at), 'MMM d, yyyy')}
                      </TableCell>
                      <TableCell>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="ghost" size="icon">
                              <Trash2 className="w-4 h-4 text-destructive" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete Contact</AlertDialogTitle>
                              <AlertDialogDescription>
                                Are you sure you want to delete {contact.name}? This action cannot be undone.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => deleteMutation.mutate(contact.id)}
                                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                              >
                                Delete
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

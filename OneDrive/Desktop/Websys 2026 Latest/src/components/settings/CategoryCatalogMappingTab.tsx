import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Trash2, Plus, Loader2, Link2 } from 'lucide-react';
import { ProductManagement } from './ProductManagement';

interface Template {
  id: string;
  name: string;
  language: string;
  status: string;
}

interface CategoryMapping {
  id: string;
  category: string;
  template_id: string | null;
  whatsapp_templates?: Template;
}

export function CategoryCatalogMappingTab() {
  const { toast } = useToast();
  const [mappings, setMappings] = useState<CategoryMapping[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  
  // For adding new mapping
  const [newCategory, setNewCategory] = useState('');
  const [newTemplateId, setNewTemplateId] = useState('');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    
    // Fetch existing mappings
    const { data: mappingsData } = await supabase
      .from('category_catalog_mapping')
      .select(`
        *,
        whatsapp_templates (id, name, language, status)
      `)
      .order('category');

    // Fetch categories from profiles
    const { data: profilesData } = await supabase
      .from('profiles')
      .select('category')
      .not('category', 'is', null)
      .neq('category', '');

    // Fetch approved templates
    const { data: templatesData } = await supabase
      .from('whatsapp_templates')
      .select('*')
      .eq('status', 'APPROVED')
      .order('name');

    setMappings((mappingsData || []) as CategoryMapping[]);
    setTemplates(templatesData || []);
    
    const uniqueCategories = [...new Set(
      (profilesData || [])
        .map((p: any) => p.category)
        .filter((c: string | null) => c && c.trim() !== '')
    )] as string[];
    setCategories(uniqueCategories);
    
    setLoading(false);
  };

  const handleAddMapping = async () => {
    if (!newCategory || !newTemplateId) {
      toast({
        title: 'Missing fields',
        description: 'Please select both a category and a template.',
        variant: 'destructive',
      });
      return;
    }

    setSaving(true);
    const { error } = await supabase
      .from('category_catalog_mapping')
      .upsert({
        category: newCategory,
        template_id: newTemplateId,
      }, { onConflict: 'category' });

    if (error) {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive',
      });
    } else {
      toast({ title: 'Mapping saved!' });
      setNewCategory('');
      setNewTemplateId('');
      fetchData();
    }
    setSaving(false);
  };

  const handleDeleteMapping = async (id: string) => {
    const { error } = await supabase
      .from('category_catalog_mapping')
      .delete()
      .eq('id', id);

    if (error) {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive',
      });
    } else {
      toast({ title: 'Mapping deleted' });
      fetchData();
    }
  };

  const unmappedCategories = categories.filter(
    cat => !mappings.some(m => m.category === cat)
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  return (
    <Tabs defaultValue="products" className="space-y-6">
      <TabsList>
        <TabsTrigger value="products">Products</TabsTrigger>
        <TabsTrigger value="mappings">Template Mappings</TabsTrigger>
      </TabsList>

      <TabsContent value="products">
        <ProductManagement />
      </TabsContent>

      <TabsContent value="mappings">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Link2 className="h-5 w-5" />
              Category Template Mapping
            </CardTitle>
            <CardDescription>
              Map categories to WhatsApp catalog templates. When a user selects a category, 
              they'll be asked if they want to view the catalog before proceeding with Q&A.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Existing Mappings */}
            {mappings.length > 0 && (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Category</TableHead>
                    <TableHead>Catalog Template</TableHead>
                    <TableHead className="w-[100px]">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mappings.map((mapping) => (
                    <TableRow key={mapping.id}>
                      <TableCell className="font-medium">{mapping.category}</TableCell>
                      <TableCell>
                        {mapping.whatsapp_templates?.name || 'No template'} 
                        {mapping.whatsapp_templates?.language && (
                          <span className="text-muted-foreground text-xs ml-2">
                            ({mapping.whatsapp_templates.language})
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDeleteMapping(mapping.id)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}

            {mappings.length === 0 && (
              <p className="text-muted-foreground text-sm">
                No catalog mappings configured. Add a mapping below.
              </p>
            )}

            {/* Add New Mapping */}
            <div className="border-t pt-4">
              <h4 className="font-medium mb-3">Add New Mapping</h4>
              <div className="flex gap-3 items-end flex-wrap">
                <div className="flex-1 min-w-[150px]">
                  <label className="text-sm text-muted-foreground mb-1 block">Category</label>
                  <Select value={newCategory} onValueChange={setNewCategory}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                    <SelectContent>
                      {unmappedCategories.map((cat) => (
                        <SelectItem key={cat} value={cat}>
                          {cat}
                        </SelectItem>
                      ))}
                      {unmappedCategories.length === 0 && (
                        <SelectItem value="_none" disabled>
                          All categories mapped
                        </SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="flex-1 min-w-[200px]">
                  <label className="text-sm text-muted-foreground mb-1 block">Catalog Template</label>
                  <Select value={newTemplateId} onValueChange={setNewTemplateId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select template" />
                    </SelectTrigger>
                    <SelectContent>
                      {templates.map((template) => (
                        <SelectItem key={template.id} value={template.id}>
                          {template.name} ({template.language})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                
                <Button 
                  onClick={handleAddMapping} 
                  disabled={saving || !newCategory || !newTemplateId}
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Plus className="h-4 w-4 mr-2" />}
                  Add Mapping
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  );
}

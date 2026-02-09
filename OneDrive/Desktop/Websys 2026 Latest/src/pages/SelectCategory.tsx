import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { MessageCircle, Loader2, Tag } from 'lucide-react';

export default function SelectCategory() {
  const [loading, setLoading] = useState(false);
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('');
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user, loading: authLoading, refetchUser, isAdmin } = useAuth();

  // Redirect admins - they don't need category
  useEffect(() => {
    if (!authLoading && user && isAdmin) {
      navigate('/leads', { replace: true });
    }
  }, [user, authLoading, isAdmin, navigate]);

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/login', { replace: true });
    }
  }, [user, authLoading, navigate]);

  // Redirect if user already has category
  useEffect(() => {
    if (!authLoading && user?.category) {
      navigate('/leads', { replace: true });
    }
  }, [user, authLoading, navigate]);

  // Fetch available categories from chatbot_settings
  useEffect(() => {
    const fetchCategories = async () => {
      const { data } = await supabase
        .from('chatbot_settings')
        .select('template_category')
        .not('template_category', 'is', null);
      
      if (data) {
        const uniqueCategories = [...new Set(data.map(d => d.template_category).filter(Boolean))] as string[];
        setCategories(uniqueCategories);
      }
    };
    fetchCategories();
  }, []);

  const handleSaveCategory = async () => {
    if (!selectedCategory) {
      toast({ 
        title: 'Category required', 
        description: 'Please select a category to continue.',
        variant: 'destructive' 
      });
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase
        .from('profiles')
        .update({ category: selectedCategory })
        .eq('user_id', user?.id);

      if (error) throw error;
      
      await refetchUser();
      
      toast({ title: 'Category saved!', description: 'You can now access your leads.' });
      navigate('/leads', { replace: true });
    } catch (error: any) {
      toast({ 
        title: 'Failed to save category', 
        description: error.message || 'Please try again.',
        variant: 'destructive' 
      });
    } finally {
      setLoading(false);
    }
  };

  // Show loading while checking auth state
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-md">
        <div className="flex items-center justify-center mb-8">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-primary flex items-center justify-center">
              <MessageCircle className="w-7 h-7 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">WhatsApp CRM</h1>
              <p className="text-sm text-muted-foreground">Complete your profile</p>
            </div>
          </div>
        </div>

        <Card className="border-border shadow-lg">
          <CardHeader className="text-center">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-2">
              <Tag className="w-6 h-6 text-primary" />
            </div>
            <CardTitle>Select Your Category</CardTitle>
            <CardDescription>
              Choose the category you'll be handling. You will only receive leads from this category.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {categories.length === 0 ? (
              <div className="text-center py-4 text-muted-foreground">
                <p>No categories available.</p>
                <p className="text-sm">Please contact your admin to set up categories.</p>
              </div>
            ) : (
              <>
                <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select your category" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button 
                  onClick={handleSaveCategory} 
                  className="w-full" 
                  disabled={loading || !selectedCategory}
                >
                  {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Continue
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { usePhoneNumber } from '@/contexts/PhoneNumberContext';
import { MessageCircleQuestion, Plus, Loader2, Trash2, X, GripVertical, ChevronDown, ChevronUp } from 'lucide-react';

interface QuestionOption {
  id: string;
  question_id: string;
  option_text: string;
  option_order: number;
}

interface CategoryQuestion {
  id: string;
  category: string;
  question_text: string;
  step_number: number;
  is_active: boolean;
  chatbot_question_options: QuestionOption[];
}

interface Category {
  id: string;
  template_category: string | null;
}

export function ChatbotQATab() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { selectedPhoneNumberId } = usePhoneNumber();
  const [dialogOpen, setDialogOpen] = useState(false);
  
  // Form state
  const [selectedCategory, setSelectedCategory] = useState('');
  const [questionText, setQuestionText] = useState('');
  const [options, setOptions] = useState<string[]>(['', '']);
  const [editingQuestion, setEditingQuestion] = useState<CategoryQuestion | null>(null);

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

  // Fetch questions with options
  const { data: questions = [], isLoading } = useQuery({
    queryKey: ['chatbot-category-questions', selectedPhoneNumberId],
    queryFn: async () => {
      let query = supabase
        .from('chatbot_category_questions')
        .select(`
          *,
          chatbot_question_options (*)
        `);
      
      // STRICT ISOLATION: Filter by selected phone number
      if (selectedPhoneNumberId) {
        query = query.eq('phone_number_id', selectedPhoneNumberId);
      }
      
      const { data, error } = await query
        .order('category')
        .order('step_number');
      
      if (error) throw error;
      return data as CategoryQuestion[];
    },
  });

  // Group questions by category
  const questionsByCategory = questions.reduce((acc, q) => {
    if (!acc[q.category]) {
      acc[q.category] = [];
    }
    acc[q.category].push(q);
    return acc;
  }, {} as Record<string, CategoryQuestion[]>);

  // Create question mutation
  const createMutation = useMutation({
    mutationFn: async () => {
      if (!selectedCategory || !questionText.trim()) {
        throw new Error('Category and question are required');
      }
      
      const validOptions = options.filter(o => o.trim());
      if (validOptions.length < 2) {
        throw new Error('At least 2 options are required');
      }

      // Get next step number for this category
      const existingQuestions = questionsByCategory[selectedCategory] || [];
      const nextStep = existingQuestions.length + 1;

      // Create question
      const { data: question, error: questionError } = await supabase
        .from('chatbot_category_questions')
        .insert({
          category: selectedCategory,
          question_text: questionText.trim(),
          step_number: nextStep,
          is_active: true,
          phone_number_id: selectedPhoneNumberId || null,
        })
        .select()
        .single();

      if (questionError) throw questionError;

      // Create options
      const optionInserts = validOptions.map((text, index) => ({
        question_id: question.id,
        option_text: text.trim(),
        option_order: index + 1,
      }));

      const { error: optionsError } = await supabase
        .from('chatbot_question_options')
        .insert(optionInserts);

      if (optionsError) throw optionsError;

      return question;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chatbot-category-questions'] });
      toast({ title: 'Question added!' });
      setDialogOpen(false);
      resetForm();
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to add question',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  // Toggle question active status
  const toggleActiveMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      const { error } = await supabase
        .from('chatbot_category_questions')
        .update({ is_active: isActive })
        .eq('id', id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chatbot-category-questions'] });
      toast({ title: 'Question updated!' });
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to update question',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  // Delete question mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('chatbot_category_questions')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chatbot-category-questions'] });
      toast({ title: 'Question deleted!' });
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to delete question',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  // Move question up/down
  const moveQuestionMutation = useMutation({
    mutationFn: async ({ questionId, direction }: { questionId: string; direction: 'up' | 'down' }) => {
      const question = questions.find(q => q.id === questionId);
      if (!question) throw new Error('Question not found');

      const categoryQuestions = questionsByCategory[question.category] || [];
      const currentIndex = categoryQuestions.findIndex(q => q.id === questionId);
      const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;

      if (targetIndex < 0 || targetIndex >= categoryQuestions.length) return;

      const targetQuestion = categoryQuestions[targetIndex];

      // Swap step numbers
      await supabase
        .from('chatbot_category_questions')
        .update({ step_number: targetQuestion.step_number })
        .eq('id', question.id);

      await supabase
        .from('chatbot_category_questions')
        .update({ step_number: question.step_number })
        .eq('id', targetQuestion.id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chatbot-category-questions'] });
    },
  });

  const resetForm = () => {
    setSelectedCategory('');
    setQuestionText('');
    setOptions(['', '']);
    setEditingQuestion(null);
  };

  const addOption = () => {
    setOptions([...options, '']);
  };

  const removeOption = (index: number) => {
    if (options.length <= 2) return;
    setOptions(options.filter((_, i) => i !== index));
  };

  const updateOption = (index: number, value: string) => {
    const newOptions = [...options];
    newOptions[index] = value;
    setOptions(newOptions);
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <MessageCircleQuestion className="w-5 h-5 text-primary" />
              </div>
              <div>
                <CardTitle>Category Q/A Templates</CardTitle>
                <CardDescription>
                  Define questions for each category. Leads select options, no free text.
                </CardDescription>
              </div>
            </div>
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button>
                  <Plus className="w-4 h-4 mr-2" />
                  Add Question
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle>Add Question</DialogTitle>
                  <DialogDescription>
                    Create a question with selectable options for a category.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 pt-4">
                  <div className="space-y-2">
                    <Label>Category *</Label>
                    <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent>
                        {categories.map((cat) => (
                          <SelectItem key={cat.id} value={cat.template_category!}>
                            {cat.template_category}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  
                  <div className="space-y-2">
                    <Label>Question *</Label>
                    <Input
                      value={questionText}
                      onChange={(e) => setQuestionText(e.target.value)}
                      placeholder="e.g., What service are you interested in?"
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label>Options (min 2) *</Label>
                    <div className="space-y-2">
                      {options.map((option, index) => (
                        <div key={index} className="flex gap-2">
                          <Input
                            value={option}
                            onChange={(e) => updateOption(index, e.target.value)}
                            placeholder={`Option ${index + 1}`}
                          />
                          {options.length > 2 && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => removeOption(index)}
                            >
                              <X className="w-4 h-4" />
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={addOption}
                      type="button"
                    >
                      <Plus className="w-4 h-4 mr-1" />
                      Add Option
                    </Button>
                  </div>
                </div>
                <DialogFooter className="mt-6">
                  <Button variant="outline" onClick={() => setDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button onClick={() => createMutation.mutate()} disabled={createMutation.isPending}>
                    {createMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                    Add Question
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
            </div>
          ) : Object.keys(questionsByCategory).length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <MessageCircleQuestion className="w-12 h-12 mx-auto mb-3 opacity-50" />
              <p>No questions defined yet.</p>
              <p className="text-sm">Add questions for each category to guide lead conversations.</p>
            </div>
          ) : (
            <Accordion type="multiple" className="w-full">
              {Object.entries(questionsByCategory).map(([category, categoryQuestions]) => (
                <AccordionItem key={category} value={category}>
                  <AccordionTrigger className="hover:no-underline">
                    <div className="flex items-center gap-3">
                      <Badge variant="secondary">{category}</Badge>
                      <span className="text-sm text-muted-foreground">
                        {categoryQuestions.length} question(s)
                      </span>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-3 pt-2">
                      {categoryQuestions
                        .sort((a, b) => a.step_number - b.step_number)
                        .map((question, index) => (
                        <div
                          key={question.id}
                          className={`p-4 rounded-lg border ${
                            question.is_active ? 'bg-card' : 'bg-muted/30 opacity-60'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-2">
                              <Badge variant="outline" className="text-xs">
                                Step {question.step_number}
                              </Badge>
                              <span className="font-medium">{question.question_text}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <div className="flex flex-col">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6"
                                  disabled={index === 0}
                                  onClick={() => moveQuestionMutation.mutate({ questionId: question.id, direction: 'up' })}
                                >
                                  <ChevronUp className="w-3 h-3" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6"
                                  disabled={index === categoryQuestions.length - 1}
                                  onClick={() => moveQuestionMutation.mutate({ questionId: question.id, direction: 'down' })}
                                >
                                  <ChevronDown className="w-3 h-3" />
                                </Button>
                              </div>
                              <Switch
                                checked={question.is_active}
                                onCheckedChange={(checked) => 
                                  toggleActiveMutation.mutate({ id: question.id, isActive: checked })
                                }
                              />
                              <AlertDialog>
                                <AlertDialogTrigger asChild>
                                  <Button variant="ghost" size="icon">
                                    <Trash2 className="w-4 h-4 text-destructive" />
                                  </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                  <AlertDialogHeader>
                                    <AlertDialogTitle>Delete Question</AlertDialogTitle>
                                    <AlertDialogDescription>
                                      Are you sure? This will also delete all options.
                                    </AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter>
                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                    <AlertDialogAction
                                      onClick={() => deleteMutation.mutate(question.id)}
                                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                    >
                                      Delete
                                    </AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-2 mt-3">
                            {question.chatbot_question_options
                              .sort((a, b) => a.option_order - b.option_order)
                              .map((option) => (
                              <Badge key={option.id} variant="outline">
                                {option.option_text}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          )}

          {/* Flow explanation */}
          <div className="mt-6 p-4 bg-muted/50 rounded-lg">
            <h4 className="font-medium mb-2">How the Chatbot Flow Works</h4>
            <ol className="list-decimal list-inside text-sm text-muted-foreground space-y-1">
              <li>New lead sends first message</li>
              <li>Bot asks: "Which category do you want to select?"</li>
              <li>Lead selects a category → assigned to that category</li>
              <li>Bot asks category-specific questions in order</li>
              <li>After all questions, bot sends thank you + assigns to matching agent</li>
            </ol>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

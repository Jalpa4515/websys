import { useState } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/hooks/use-toast';
import { signUp, assignUserRole } from '@/lib/auth';
import { useSubscription } from '@/hooks/useSubscription';
import { Users, Plus, Trash2, Loader2, Shield, User, Tag, Edit2, Crown, Star } from 'lucide-react';
import { format } from 'date-fns';

interface UserWithRole {
  id: string;
  user_id: string;
  full_name: string;
  email: string;
  role: 'admin' | 'agent';
  category: string | null;
  created_at: string;
}

const SUPER_ADMIN_EMAIL = 'jalpapanchal1998@gmail.com';

export default function UsersPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { isSuperAdmin } = useSubscription();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<UserWithRole | null>(null);
  const [editRoleUser, setEditRoleUser] = useState<UserWithRole | null>(null);
  const [newRole, setNewRole] = useState<'admin' | 'agent'>('agent');
  const [selectedUsers, setSelectedUsers] = useState<Set<string>>(new Set());
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);

  // Fetch categories
  const { data: categories = [] } = useQuery({
    queryKey: ['chatbot-categories'],
    queryFn: async () => {
      const { data } = await supabase
        .from('chatbot_settings')
        .select('template_category')
        .not('template_category', 'is', null);
      
      if (data) {
        return [...new Set(data.map(d => d.template_category).filter(Boolean))] as string[];
      }
      return [];
    },
  });

  const { data: users = [], isLoading } = useQuery({
    queryKey: ['users-with-roles'],
    queryFn: async () => {
      const { data: roles, error } = await supabase
        .from('user_roles')
        .select(`
          id,
          user_id,
          role,
          created_at
        `);
      
      if (error) throw error;

      const userIds = roles.map(r => r.user_id);
      const { data: profiles } = await supabase
        .from('profiles')
        .select('user_id, full_name, category')
        .in('user_id', userIds);

      // Get emails from auth - this works via edge function or RLS
      return roles.map(role => ({
        ...role,
        full_name: profiles?.find(p => p.user_id === role.user_id)?.full_name || 'Unknown',
        category: profiles?.find(p => p.user_id === role.user_id)?.category || null,
        email: '',
      })) as UserWithRole[];
    },
  });

  const createUserMutation = useMutation({
    mutationFn: async (data: { email: string; password: string; fullName: string; category: string }) => {
      const result = await signUp(data.email, data.password, data.fullName);
      
      if (result.user) {
        // Always assign agent role when creating via this form
        await assignUserRole(result.user.id, 'agent');
        
        if (data.category) {
          await new Promise(resolve => setTimeout(resolve, 200));
          await supabase
            .from('profiles')
            .update({ category: data.category })
            .eq('user_id', result.user.id);
        }
      }
      
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users-with-roles'] });
      toast({ title: 'Agent created successfully!' });
      setDialogOpen(false);
      setSelectedCategory('');
    },
    onError: (error: any) => {
      toast({ 
        title: 'Failed to create agent', 
        description: error.message,
        variant: 'destructive' 
      });
    },
  });

  const deleteUserMutation = useMutation({
    mutationFn: async (userId: string) => {
      const response = await supabase.functions.invoke('delete-user', {
        body: { userId },
      });

      if (response.error) {
        throw new Error(response.error.message || 'Failed to delete user');
      }

      if (response.data?.error) {
        throw new Error(response.data.error);
      }

      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users-with-roles'] });
      toast({ title: 'User deleted successfully!' });
      setDeleteConfirmUser(null);
    },
    onError: (error: any) => {
      toast({ 
        title: 'Failed to delete user', 
        description: error.message,
        variant: 'destructive' 
      });
    },
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: async (userIds: string[]) => {
      const results = await Promise.allSettled(
        userIds.map(userId => 
          supabase.functions.invoke('delete-user', { body: { userId } })
        )
      );
      
      const failures = results.filter(r => r.status === 'rejected' || (r.status === 'fulfilled' && r.value.error));
      if (failures.length > 0) {
        throw new Error(`Failed to delete ${failures.length} user(s)`);
      }
      
      return results;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users-with-roles'] });
      toast({ title: `${selectedUsers.size} user(s) deleted successfully!` });
      setSelectedUsers(new Set());
      setBulkDeleteConfirm(false);
    },
    onError: (error: any) => {
      queryClient.invalidateQueries({ queryKey: ['users-with-roles'] });
      toast({ 
        title: 'Some deletions failed', 
        description: error.message,
        variant: 'destructive' 
      });
      setSelectedUsers(new Set());
      setBulkDeleteConfirm(false);
    },
  });

  const updateRoleMutation = useMutation({
    mutationFn: async ({ userId, newRole }: { userId: string; newRole: 'admin' | 'agent' }) => {
      const response = await supabase.functions.invoke('update-user-role', {
        body: { userId, newRole },
      });

      if (response.error) {
        throw new Error(response.error.message || 'Failed to update role');
      }

      if (response.data?.error) {
        throw new Error(response.data.error);
      }

      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users-with-roles'] });
      toast({ title: 'Role updated successfully!' });
      setEditRoleUser(null);
    },
    onError: (error: any) => {
      toast({ 
        title: 'Failed to update role', 
        description: error.message,
        variant: 'destructive' 
      });
    },
  });

  const handleCreateUser = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    
    if (categories.length > 0 && !selectedCategory) {
      toast({ 
        title: 'Category required', 
        description: 'Please select a category for the agent.',
        variant: 'destructive' 
      });
      return;
    }
    
    setCreating(true);

    const formData = new FormData(e.currentTarget);
    const email = formData.get('email') as string;
    const password = formData.get('password') as string;
    const fullName = formData.get('fullName') as string;

    try {
      await createUserMutation.mutateAsync({ email, password, fullName, category: selectedCategory });
    } finally {
      setCreating(false);
    }
  };

  const handleEditRole = (user: UserWithRole) => {
    setEditRoleUser(user);
    setNewRole(user.role);
  };

  const confirmUpdateRole = () => {
    if (editRoleUser) {
      updateRoleMutation.mutate({ userId: editRoleUser.user_id, newRole });
    }
  };

  const toggleUserSelection = (userId: string) => {
    const newSelected = new Set(selectedUsers);
    if (newSelected.has(userId)) {
      newSelected.delete(userId);
    } else {
      newSelected.add(userId);
    }
    setSelectedUsers(newSelected);
  };

  const toggleSelectAllAgents = () => {
    if (selectedUsers.size === agents.length) {
      setSelectedUsers(new Set());
    } else {
      setSelectedUsers(new Set(agents.map(a => a.user_id)));
    }
  };

  const handleBulkDelete = () => {
    if (selectedUsers.size > 0) {
      setBulkDeleteConfirm(true);
    }
  };

  const confirmBulkDelete = () => {
    bulkDeleteMutation.mutate(Array.from(selectedUsers));
  };

  // Check if user is super admin
  const isSuperAdminUser = (user: UserWithRole) => {
    return user.full_name.toLowerCase().includes('jalpa') || 
           user.email === SUPER_ADMIN_EMAIL;
  };

  const superAdmins = users.filter(u => isSuperAdminUser(u));
  const admins = users.filter(u => u.role === 'admin' && !isSuperAdminUser(u));
  const agents = users.filter(u => u.role === 'agent');

  return (
    <DashboardLayout title="User Management">
      <div className="p-4 md:p-6">
        <Card>
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                <Users className="w-4 h-4 text-primary" />
              </div>
              <div>
                <CardTitle className="text-lg">Team Members</CardTitle>
                <CardDescription className="text-xs">
                  Manage admins and agents who can access the CRM
                </CardDescription>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {selectedUsers.size > 0 && (
                <Button variant="destructive" size="sm" onClick={handleBulkDelete}>
                  <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                  <span className="hidden sm:inline">Delete</span> ({selectedUsers.size})
                </Button>
              )}
              
              <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogTrigger asChild>
                  <Button size="sm">
                    <Plus className="w-3.5 h-3.5 mr-1.5" />
                    Add Agent
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Add New Agent</DialogTitle>
                    <DialogDescription>
                      Create an agent account with email and password. They will be able to view leads in their assigned category only.
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleCreateUser} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="fullName">Full Name</Label>
                      <Input id="fullName" name="fullName" required placeholder="John Doe" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="email">Email (Username)</Label>
                      <Input id="email" name="email" type="email" required placeholder="agent@example.com" />
                      <p className="text-xs text-muted-foreground">
                        Agent will use this email to login
                      </p>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="password">Password</Label>
                      <Input id="password" name="password" type="password" minLength={6} required placeholder="••••••••" />
                    </div>
                    {categories.length > 0 && (
                      <div className="space-y-2">
                        <Label>Category *</Label>
                        <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                          <SelectTrigger>
                            <SelectValue placeholder="Select category" />
                          </SelectTrigger>
                          <SelectContent>
                            {categories.map((cat) => (
                              <SelectItem key={cat} value={cat}>
                                {cat}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <p className="text-xs text-muted-foreground">
                          Agent will only see leads from this category
                        </p>
                      </div>
                    )}
                    <Button type="submit" className="w-full" disabled={creating}>
                      {creating && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                      Create Agent
                    </Button>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
              </div>
            ) : users.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Users className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p>No team members yet</p>
                <p className="text-sm">Add your first agent to get started</p>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Super Admin Section */}
                {superAdmins.length > 0 && (
                  <div>
                    <h3 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
                      <Crown className="w-4 h-4 text-superadmin" />
                      Super Admin
                    </h3>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-12"></TableHead>
                          <TableHead>Name</TableHead>
                          <TableHead>Role</TableHead>
                          <TableHead>Joined</TableHead>
                          <TableHead className="text-right">Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {superAdmins.map((user) => (
                          <TableRow key={user.id}>
                            <TableCell>
                              <span className="text-xs text-muted-foreground">—</span>
                            </TableCell>
                            <TableCell className="font-medium">
                              <div className="flex items-center gap-2">
                                <div className="w-8 h-8 rounded-full bg-superadmin/10 flex items-center justify-center">
                                  <Crown className="w-4 h-4 text-superadmin" />
                                </div>
                                <div>
                                  {user.full_name}
                                  <p className="text-xs text-muted-foreground">{SUPER_ADMIN_EMAIL}</p>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell>
                              <Badge className="bg-superadmin text-superadmin-foreground border-0">
                                <Star className="w-3 h-3 mr-1" />
                                Super Admin
                              </Badge>
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {format(new Date(user.created_at), 'MMM d, yyyy')}
                            </TableCell>
                            <TableCell className="text-right">
                              <span className="text-xs text-muted-foreground">Protected</span>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}

                {/* Admin Section */}
                {admins.length > 0 && (
                  <div>
                    <h3 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
                      <Shield className="w-4 h-4" />
                      Admins ({admins.length})
                    </h3>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-12"></TableHead>
                          <TableHead>Name</TableHead>
                          <TableHead>Role</TableHead>
                          <TableHead>Joined</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {admins.map((user) => (
                          <TableRow key={user.id}>
                            <TableCell>
                              <span className="text-xs text-muted-foreground">—</span>
                            </TableCell>
                            <TableCell className="font-medium">
                              <div className="flex items-center gap-2">
                                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                                  <Shield className="w-4 h-4 text-primary" />
                                </div>
                                {user.full_name}
                              </div>
                            </TableCell>
                            <TableCell>
                              <Badge variant="default">Admin</Badge>
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {format(new Date(user.created_at), 'MMM d, yyyy')}
                            </TableCell>
                            <TableCell className="text-right">
                              {isSuperAdmin && (
                                <div className="flex items-center justify-end gap-2">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => handleEditRole(user)}
                                    title="Edit role"
                                  >
                                    <Edit2 className="w-4 h-4" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => setDeleteConfirmUser(user)}
                                    title="Delete user"
                                  >
                                    <Trash2 className="w-4 h-4 text-destructive" />
                                  </Button>
                                </div>
                              )}
                              {!isSuperAdmin && (
                                <span className="text-xs text-muted-foreground">—</span>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}

                {/* Agents Section */}
                <div>
                  <h3 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
                    <User className="w-4 h-4" />
                    Agents ({agents.length})
                  </h3>
                  {agents.length === 0 ? (
                    <div className="text-center py-6 text-muted-foreground border rounded-lg">
                      <User className="w-8 h-8 mx-auto mb-2 opacity-50" />
                      <p className="text-sm">No agents yet</p>
                      <p className="text-xs">Click "Add Agent" to create one</p>
                    </div>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-12">
                            <Checkbox 
                              checked={agents.length > 0 && selectedUsers.size === agents.length}
                              onCheckedChange={toggleSelectAllAgents}
                            />
                          </TableHead>
                          <TableHead>Name</TableHead>
                          <TableHead>Category</TableHead>
                          <TableHead>Role</TableHead>
                          <TableHead>Joined</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {agents.map((user) => (
                          <TableRow key={user.id}>
                            <TableCell>
                              <Checkbox 
                                checked={selectedUsers.has(user.user_id)}
                                onCheckedChange={() => toggleUserSelection(user.user_id)}
                              />
                            </TableCell>
                            <TableCell className="font-medium">
                              <div className="flex items-center gap-2">
                                <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center">
                                  <User className="w-4 h-4 text-muted-foreground" />
                                </div>
                                {user.full_name}
                              </div>
                            </TableCell>
                            <TableCell>
                              {user.category ? (
                                <Badge variant="outline" className="flex items-center gap-1 w-fit">
                                  <Tag className="w-3 h-3" />
                                  {user.category}
                                </Badge>
                              ) : (
                                <span className="text-muted-foreground text-sm">—</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge variant="secondary">Agent</Badge>
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {format(new Date(user.created_at), 'MMM d, yyyy')}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-2">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleEditRole(user)}
                                  title="Edit role"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => setDeleteConfirmUser(user)}
                                  title="Delete user"
                                >
                                  <Trash2 className="w-4 h-4 text-destructive" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Delete Confirmation Dialog */}
        <AlertDialog open={!!deleteConfirmUser} onOpenChange={() => setDeleteConfirmUser(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete User</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to permanently delete {deleteConfirmUser?.full_name}? 
                This action cannot be undone and will remove all their data.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => deleteConfirmUser && deleteUserMutation.mutate(deleteConfirmUser.user_id)}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {deleteUserMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                ) : (
                  <Trash2 className="w-4 h-4 mr-2" />
                )}
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Bulk Delete Confirmation */}
        <AlertDialog open={bulkDeleteConfirm} onOpenChange={setBulkDeleteConfirm}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete {selectedUsers.size} Users</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to permanently delete {selectedUsers.size} user(s)? 
                This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={confirmBulkDelete}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {bulkDeleteMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                ) : (
                  <Trash2 className="w-4 h-4 mr-2" />
                )}
                Delete All
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Edit Role Dialog */}
        <AlertDialog open={!!editRoleUser} onOpenChange={() => setEditRoleUser(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Change User Role</AlertDialogTitle>
              <AlertDialogDescription>
                Update the role for {editRoleUser?.full_name}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="py-4">
              <Label>Role</Label>
              <Select value={newRole} onValueChange={(v) => setNewRole(v as 'admin' | 'agent')}>
                <SelectTrigger className="mt-2">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">
                    <div className="flex items-center gap-2">
                      <Shield className="w-4 h-4" />
                      Admin
                    </div>
                  </SelectItem>
                  <SelectItem value="agent">
                    <div className="flex items-center gap-2">
                      <User className="w-4 h-4" />
                      Agent
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground mt-2">
                {newRole === 'admin' 
                  ? 'Admins have full access to all features including settings, users, and billing.'
                  : 'Agents can only view leads in their assigned category and chat with customers.'
                }
              </p>
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={confirmUpdateRole}>
                {updateRoleMutation.isPending && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
                Update Role
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </DashboardLayout>
  );
}

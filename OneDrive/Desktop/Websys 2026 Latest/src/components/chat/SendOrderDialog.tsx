import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Loader2, ShoppingCart, Plus, Minus, Trash2 } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';

interface Product {
  id: string;
  name: string;
  price: number | null;
  description: string | null;
  category: string;
  image_url: string | null;
}

interface CartItem {
  productId: string;
  productName: string;
  price: number;
  quantity: number;
}

interface SendOrderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  leadId: string;
  phoneNumber: string;
  fromPhoneNumberId: string;
  customerName?: string | null;
  onOrderSent?: () => void;
}

export function SendOrderDialog({
  open,
  onOpenChange,
  leadId,
  phoneNumber,
  fromPhoneNumberId,
  customerName,
  onOrderSent,
}: SendOrderDialogProps) {
  const { toast } = useToast();
  const [cart, setCart] = useState<CartItem[]>([]);
  const [shippingAddress, setShippingAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [notes, setNotes] = useState('');

  const { data: products, isLoading } = useQuery({
    queryKey: ['catalog-products'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('catalog_products')
        .select('*')
        .eq('is_active', true)
        .order('category', { ascending: true })
        .order('name', { ascending: true });

      if (error) throw error;
      return data as Product[];
    },
    enabled: open,
  });

  const sendOrderMutation = useMutation({
    mutationFn: async () => {
      if (cart.length === 0) {
        throw new Error('Please add at least one product to the order');
      }

      const session = await supabase.auth.getSession();
      const token = session.data.session?.access_token;

      const { data, error } = await supabase.functions.invoke('send-order-details', {
        body: {
          leadId,
          phoneNumber,
          fromPhoneNumberId,
          items: cart,
          customerName,
          shippingAddress: shippingAddress || undefined,
          city: city || undefined,
          state: state || undefined,
          postalCode: postalCode || undefined,
          notes: notes || undefined,
        },
        headers: { Authorization: `Bearer ${token}` },
      });

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast({ title: 'Order request sent successfully!' });
      setCart([]);
      setShippingAddress('');
      setCity('');
      setState('');
      setPostalCode('');
      setNotes('');
      onOpenChange(false);
      onOrderSent?.();
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to send order',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const addToCart = (product: Product) => {
    if (!product.price) {
      toast({
        title: 'Product has no price',
        description: 'Cannot add products without a price to the order.',
        variant: 'destructive',
      });
      return;
    }

    setCart((prev) => {
      const existing = prev.find((item) => item.productId === product.id);
      if (existing) {
        return prev.map((item) =>
          item.productId === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          productName: product.name,
          price: product.price,
          quantity: 1,
        },
      ];
    });
  };

  const updateQuantity = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.productId === productId
            ? { ...item, quantity: Math.max(0, item.quantity + delta) }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  };

  const totalAmount = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const groupedProducts = products?.reduce((acc, product) => {
    if (!acc[product.category]) {
      acc[product.category] = [];
    }
    acc[product.category].push(product);
    return acc;
  }, {} as Record<string, Product[]>);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShoppingCart className="w-5 h-5" />
            Create Order for {customerName || phoneNumber}
          </DialogTitle>
          <DialogDescription>
            Select products and send a payment request via WhatsApp
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-4 max-h-[60vh]">
          {/* Product Selection */}
          <div className="border rounded-lg p-4">
            <h3 className="font-semibold mb-3">Products</h3>
            {isLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="w-6 h-6 animate-spin" />
              </div>
            ) : (
              <ScrollArea className="h-[400px] pr-4">
                {groupedProducts &&
                  Object.entries(groupedProducts).map(([category, categoryProducts]) => (
                    <div key={category} className="mb-4">
                      <Badge variant="outline" className="mb-2">
                        {category}
                      </Badge>
                      <div className="space-y-2">
                        {categoryProducts.map((product) => (
                          <div
                            key={product.id}
                            className="flex items-center justify-between p-2 border rounded hover:bg-muted/50 cursor-pointer"
                            onClick={() => addToCart(product)}
                          >
                            <div className="flex-1 min-w-0">
                              <p className="font-medium truncate">{product.name}</p>
                              <p className="text-sm text-muted-foreground">
                                {product.price
                                  ? `₹${product.price.toFixed(2)}`
                                  : 'Price on request'}
                              </p>
                            </div>
                            <Button size="sm" variant="ghost" disabled={!product.price}>
                              <Plus className="w-4 h-4" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
              </ScrollArea>
            )}
          </div>

          {/* Cart & Shipping */}
          <div className="border rounded-lg p-4 flex flex-col">
            <h3 className="font-semibold mb-3">Order Details</h3>
            
            {/* Cart Items */}
            <div className="flex-1 overflow-auto mb-4">
              {cart.length === 0 ? (
                <p className="text-muted-foreground text-center py-4">
                  Click products to add to order
                </p>
              ) : (
                <div className="space-y-2">
                  {cart.map((item) => (
                    <div
                      key={item.productId}
                      className="flex items-center justify-between p-2 bg-muted/50 rounded"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="font-medium truncate">{item.productName}</p>
                        <p className="text-sm text-muted-foreground">
                          ₹{item.price.toFixed(2)} × {item.quantity}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onClick={() => updateQuantity(item.productId, -1)}
                        >
                          <Minus className="w-3 h-3" />
                        </Button>
                        <span className="w-6 text-center">{item.quantity}</span>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onClick={() => updateQuantity(item.productId, 1)}
                        >
                          <Plus className="w-3 h-3" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-destructive"
                          onClick={() => removeFromCart(item.productId)}
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Total */}
            {cart.length > 0 && (
              <div className="border-t pt-2 mb-4">
                <div className="flex justify-between font-semibold">
                  <span>Total</span>
                  <span>₹{totalAmount.toFixed(2)}</span>
                </div>
              </div>
            )}

            {/* Shipping Info */}
            <div className="space-y-3 border-t pt-3">
              <h4 className="text-sm font-medium">Shipping (Optional)</h4>
              <div>
                <Label htmlFor="address" className="text-xs">Address</Label>
                <Input
                  id="address"
                  placeholder="Door/Street"
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  className="h-8 text-sm"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <Label className="text-xs">City</Label>
                  <Input
                    placeholder="City"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="h-8 text-sm"
                  />
                </div>
                <div>
                  <Label className="text-xs">State</Label>
                  <Input
                    placeholder="State"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    className="h-8 text-sm"
                  />
                </div>
                <div>
                  <Label className="text-xs">PIN</Label>
                  <Input
                    placeholder="6 digits"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    className="h-8 text-sm"
                    maxLength={6}
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="notes" className="text-xs">Notes</Label>
                <Textarea
                  id="notes"
                  placeholder="Order notes..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="h-16 text-sm resize-none"
                />
              </div>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => sendOrderMutation.mutate()}
            disabled={cart.length === 0 || sendOrderMutation.isPending}
          >
            {sendOrderMutation.isPending ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <ShoppingCart className="w-4 h-4 mr-2" />
            )}
            Send Order (₹{totalAmount.toFixed(2)})
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

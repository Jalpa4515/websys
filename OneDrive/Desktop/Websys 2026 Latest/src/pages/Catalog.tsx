import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { ProductManagement } from '@/components/settings/ProductManagement';
import { CategoryCatalogMappingTab } from '@/components/settings/CategoryCatalogMappingTab';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Package, MessageSquare } from 'lucide-react';

export default function Catalog() {
  return (
    <DashboardLayout title="Catalog">
      <div className="p-6 max-w-6xl">
        <Tabs defaultValue="products" className="space-y-6">
          <TabsList>
            <TabsTrigger value="products" className="flex items-center gap-2">
              <Package className="w-4 h-4" />
              Products
            </TabsTrigger>
            <TabsTrigger value="templates" className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4" />
              Catalog Templates
            </TabsTrigger>
          </TabsList>

          <TabsContent value="products">
            <ProductManagement />
          </TabsContent>

          <TabsContent value="templates">
            <CategoryCatalogMappingTab />
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
}

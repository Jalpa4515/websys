import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { ContactsPage } from '@/components/contacts/ContactsPage';

export default function Contacts() {
  return (
    <DashboardLayout title="Contacts">
      <div className="p-4 md:p-6 max-w-7xl mx-auto">
        <ContactsPage />
      </div>
    </DashboardLayout>
  );
}

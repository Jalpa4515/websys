 import { Phone, CheckCircle2 } from 'lucide-react';
 import { usePhoneNumber } from '@/contexts/PhoneNumberContext';
 import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
 } from '@/components/ui/select';
 import { Skeleton } from '@/components/ui/skeleton';
 import { Badge } from '@/components/ui/badge';
 
 export function PhoneNumberSwitch() {
   const { phoneNumbers, selectedPhoneNumberId, setSelectedPhoneNumberId, isLoading, currentPhoneNumber } = usePhoneNumber();
 
   if (isLoading) {
     return <Skeleton className="h-9 w-32 md:w-48" />;
   }
 
   if (phoneNumbers.length === 0) {
     return (
       <div className="flex items-center gap-1.5 text-xs text-muted-foreground px-2 py-1.5 rounded-md border border-dashed bg-background">
         <Phone className="w-3.5 h-3.5" />
         <span className="hidden sm:inline">No phone numbers</span>
       </div>
     );
   }
 
   if (phoneNumbers.length === 1) {
     return (
       <div className="flex items-center gap-2 px-2 py-1.5 rounded-md border border-border bg-background">
         <Phone className="w-3.5 h-3.5 text-primary shrink-0" />
         <div className="flex flex-col min-w-0">
           <span className="text-xs font-medium truncate max-w-[100px] md:max-w-[140px]">
             {phoneNumbers[0].display_phone_number}
           </span>
           {phoneNumbers[0].verified_name && (
             <span className="text-[9px] text-muted-foreground truncate hidden md:block max-w-[140px]">
               {phoneNumbers[0].verified_name}
             </span>
           )}
         </div>
         <Badge variant="secondary" className="text-[9px] px-1 py-0 bg-primary/10 text-primary border-0 shrink-0 hidden sm:flex items-center gap-0.5">
           <CheckCircle2 className="w-2.5 h-2.5" />
           <span className="hidden md:inline">Active</span>
         </Badge>
       </div>
     );
   }
 
   return (
     <Select value={selectedPhoneNumberId || ''} onValueChange={setSelectedPhoneNumberId}>
       <SelectTrigger className="w-[140px] md:w-[200px] h-9 border-border bg-background text-xs">
         <div className="flex items-center gap-1.5 flex-1 min-w-0">
           <Phone className="w-3.5 h-3.5 text-primary shrink-0" />
           <div className="flex flex-col items-start flex-1 min-w-0">
             <span className="text-xs font-medium truncate">
               {currentPhoneNumber?.display_phone_number || 'Select'}
             </span>
             {currentPhoneNumber?.verified_name && (
               <span className="text-[9px] text-muted-foreground truncate hidden md:block">
                 {currentPhoneNumber.verified_name}
               </span>
             )}
           </div>
           <Badge variant="secondary" className="text-[8px] px-1 py-0 bg-primary/10 text-primary border-0 shrink-0 hidden sm:block">
             Active
           </Badge>
         </div>
       </SelectTrigger>
       <SelectContent align="end">
         {phoneNumbers.map((phone) => (
           <SelectItem key={phone.phone_number_id} value={phone.phone_number_id}>
             <div className="flex items-center gap-2">
               <div className="flex flex-col">
                 <span className="font-medium text-xs">{phone.display_phone_number}</span>
                 {phone.verified_name && (
                   <span className="text-[10px] text-muted-foreground">{phone.verified_name}</span>
                 )}
               </div>
               {phone.is_verified && (
                 <CheckCircle2 className="w-3 h-3 text-primary ml-auto" />
               )}
             </div>
           </SelectItem>
         ))}
       </SelectContent>
     </Select>
   );
 }

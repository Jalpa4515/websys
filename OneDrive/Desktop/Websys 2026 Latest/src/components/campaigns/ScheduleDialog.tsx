import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { CalendarIcon, Clock, Check } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

interface ScheduleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (schedule: { date: Date; time: string; frequency: string }) => void;
}

export function ScheduleDialog({ open, onOpenChange, onConfirm }: ScheduleDialogProps) {
  const [frequency, setFrequency] = useState('once');
  const [date, setDate] = useState<Date | undefined>(undefined);
  const [time, setTime] = useState('');

  const handleConfirm = () => {
    if (!date || !time) return;
    onConfirm({ date, time, frequency });
    // Reset
    setFrequency('once');
    setDate(undefined);
    setTime('');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[400px]">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-primary" />
            <DialogTitle>Schedule Campaign</DialogTitle>
          </div>
        </DialogHeader>
        
        <div className="space-y-6 pt-4">
          {/* Frequency */}
          <div className="space-y-2">
            <Label>Frequency</Label>
            <ToggleGroup
              type="single"
              value={frequency}
              onValueChange={(val) => val && setFrequency(val)}
              className="justify-start"
            >
              <ToggleGroupItem value="once" className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
                Once
              </ToggleGroupItem>
              <ToggleGroupItem value="daily" className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
                Daily
              </ToggleGroupItem>
              <ToggleGroupItem value="weekly" className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
                Weekly
              </ToggleGroupItem>
              <ToggleGroupItem value="monthly" className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
                Monthly
              </ToggleGroupItem>
            </ToggleGroup>
          </div>

          {/* Date Picker */}
          <div className="space-y-2">
            <Label>Schedule Date</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(
                    "w-full justify-start text-left font-normal",
                    !date && "text-muted-foreground"
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {date ? format(date, "PPP") : "Pick a date"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={date}
                  onSelect={setDate}
                  initialFocus
                  disabled={(d) => {
                    const today = new Date();
                    today.setHours(0, 0, 0, 0);
                    return d < today;
                  }}
                />
              </PopoverContent>
            </Popover>
          </div>

          {/* Time Picker */}
          <div className="space-y-2">
            <Label>Schedule Time</Label>
            <div className="relative">
              <Input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full"
              />
              <Clock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button 
            onClick={handleConfirm} 
            disabled={!date || !time}
            className="gap-2"
          >
            <Check className="w-4 h-4" />
            Confirm Schedule
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

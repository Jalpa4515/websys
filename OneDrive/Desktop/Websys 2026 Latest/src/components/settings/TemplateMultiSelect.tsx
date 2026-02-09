import { useState } from 'react';
import { Check, ChevronsUpDown, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { cn } from '@/lib/utils';

interface Template {
  id: string;
  name: string;
  language: string;
  status: string;
  category: string | null;
}

interface TemplateMultiSelectProps {
  templates: Template[];
  selectedIds: string[];
  onSelectionChange: (ids: string[]) => void;
  placeholder?: string;
  disabled?: boolean;
}

export function TemplateMultiSelect({
  templates,
  selectedIds,
  onSelectionChange,
  placeholder = 'Select templates...',
  disabled = false,
}: TemplateMultiSelectProps) {
  const [open, setOpen] = useState(false);

  const toggleTemplate = (templateId: string) => {
    if (selectedIds.includes(templateId)) {
      onSelectionChange(selectedIds.filter(id => id !== templateId));
    } else {
      onSelectionChange([...selectedIds, templateId]);
    }
  };

  const removeTemplate = (templateId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    onSelectionChange(selectedIds.filter(id => id !== templateId));
  };

  const selectedTemplates = templates.filter(t => selectedIds.includes(t.id));

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between min-h-[40px] h-auto py-2"
          disabled={disabled || templates.length === 0}
        >
          <div className="flex flex-wrap gap-1 flex-1 text-left">
            {selectedTemplates.length > 0 ? (
              selectedTemplates.map((template) => (
                <Badge
                  key={template.id}
                  variant="secondary"
                  className="mr-1 mb-0"
                >
                  {template.name}
                  <button
                    className="ml-1 ring-offset-background rounded-full outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => removeTemplate(template.id, e)}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))
            ) : (
              <span className="text-muted-foreground">
                {templates.length === 0 ? 'No templates available' : placeholder}
              </span>
            )}
          </div>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-full p-0 min-w-[300px]" align="start">
        <Command>
          <CommandInput placeholder="Search templates..." />
          <CommandList>
            <CommandEmpty>No templates found.</CommandEmpty>
            <CommandGroup>
              {templates.map((template) => (
                <CommandItem
                  key={template.id}
                  value={template.name}
                  onSelect={() => toggleTemplate(template.id)}
                >
                  <Check
                    className={cn(
                      'mr-2 h-4 w-4',
                      selectedIds.includes(template.id) ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                  <div className="flex flex-col">
                    <span>{template.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {template.language} • {template.category || 'Unknown'}
                    </span>
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

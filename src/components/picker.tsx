import { Combobox } from "@base-ui/react/combobox";
import { Check, ChevronDown, X } from "lucide-react";
import { useCallback, useState } from "react";

export type Choice = { value: string; label: string };
/** Searchable select for lists too long to scan. */
export function Picker({
  id,
  choices,
  value,
  change,
  disabled,
  invalid,
  describedBy,
  field,
  placeholder,
}: {
  id: string;
  choices: Choice[];
  value: string;
  change: (value: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  field: string;
  placeholder: string;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  // A modal dialog hides everything outside it, so the list lives inside.
  const [layer, setLayer] = useState<HTMLElement | null>(null);
  const attach = useCallback((node: HTMLDivElement | null) => {
    setAnchor(node);
    setLayer(node?.closest("dialog") ?? null);
  }, []);
  return (
    <Combobox.Root
      items={choices}
      value={choices.find((c) => c.value === value) ?? null}
      onValueChange={(c: Choice | null) => change(c?.value ?? "")}
      isItemEqualToValue={(a: Choice, b: Choice) => a.value === b.value}
      disabled={disabled}
    >
      <div className="picker" ref={attach}>
        <Combobox.Input
          id={id}
          data-field={field}
          placeholder={placeholder}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
        />
        {value && !disabled ? (
          <Combobox.Clear className="icon" aria-label="Clear selection">
            <X />
          </Combobox.Clear>
        ) : (
          <Combobox.Trigger className="icon" aria-label="Show options">
            <ChevronDown />
          </Combobox.Trigger>
        )}
      </div>
      <Combobox.Portal container={layer ?? undefined}>
        <Combobox.Positioner
          anchor={anchor}
          positionMethod="fixed"
          sideOffset={4}
          className="pickerLayer"
        >
          <Combobox.Popup className="pickerList">
            <Combobox.Empty>
              <p>No matches. Try a shorter search.</p>
            </Combobox.Empty>
            <Combobox.List>
              {(c: Choice) => (
                <Combobox.Item key={c.value} value={c}>
                  {c.label}
                  <Combobox.ItemIndicator>
                    <Check />
                  </Combobox.ItemIndicator>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}

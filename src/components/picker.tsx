import { Combobox } from "@base-ui/react/combobox";
import { Check, ChevronDown, X } from "lucide-react";
import { useState } from "react";
import { t } from "@/lib/i18n";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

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
  return (
    <Combobox.Root
      items={choices}
      value={choices.find((c) => c.value === value) ?? null}
      onValueChange={(c: Choice | null) => change(c?.value ?? "")}
      isItemEqualToValue={(a: Choice, b: Choice) => a.value === b.value}
      disabled={disabled}
    >
      <div className="picker" ref={setAnchor}>
        <Combobox.Input
          render={<Input />}
          id={id}
          data-field={field}
          placeholder={placeholder}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
        />
        {value && !disabled ? (
          <Combobox.Clear
            render={<Button variant="ghost" size="icon-sm" />}
            aria-label={t("Clear selection")}
          >
            <X />
          </Combobox.Clear>
        ) : (
          <Combobox.Trigger
            render={<Button variant="ghost" size="icon-sm" />}
            aria-label={t("Show options")}
          >
            <ChevronDown />
          </Combobox.Trigger>
        )}
      </div>
      <Combobox.Portal>
        <Combobox.Positioner anchor={anchor} sideOffset={4} className="z-50">
          <Combobox.Popup className="pickerList">
            <Combobox.Empty>
              <p>{t("No matches. Try a shorter search.")}</p>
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

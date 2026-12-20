"use client";

import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "@fixture/design-system/lib/utils";

// Compasso's TextInput: the field fills with its blue under the pointer and in focus.
const textFieldVariants = cva(
  "group/field relative flex w-full border border-neutral-200 bg-neutral-100 transition-colors focus-within:border-royal-600 hover:border-royal-600 has-disabled:pointer-events-none has-disabled:opacity-60",
  {
    variants: {
      variant: {
        // The label and the input share a row.
        pill: "h-11 items-center rounded-full hover:bg-white",
        // The label over the input.
        stacked: "flex-col rounded-md",
        // A cell: no label drawn, and no border until it is pointed at.
        table: "h-12 border-transparent bg-white",
      },
    },
    defaultVariants: {
      variant: "pill",
    },
  },
);

const inputVariants = cva(
  "min-w-0 bg-white text-neutral-800 outline-none transition-colors placeholder:text-neutral-600/50 group-hover/field:bg-royal-500 group-hover/field:text-white group-hover/field:scheme-dark group-hover/field:placeholder:text-white/70 focus:bg-royal-500 focus:text-white focus:scheme-dark focus:placeholder:text-white/70 read-only:pointer-events-none read-only:bg-white! read-only:text-neutral-800!",
  {
    variants: {
      variant: {
        pill: "h-full w-1/2 flex-1 rounded-full px-4 text-[0.95rem]",
        stacked: "h-10 w-full rounded-b-[5px] border-t border-neutral-200 px-4 text-[1.0625rem]",
        table: "size-full px-2 text-[0.885rem]",
      },
    },
  },
);

type TextFieldProps = React.ComponentProps<"input"> &
  VariantProps<typeof textFieldVariants> & {
    label: string;
  };

function TextField({ className, variant = "pill", label, id, ...props }: TextFieldProps) {
  const generated = React.useId();
  const inputId = id ?? generated;

  return (
    <div data-slot="text-field" className={cn(textFieldVariants({ variant }), className)}>
      <label
        htmlFor={inputId}
        className={cn(
          "text-[0.8rem] font-medium text-neutral-500",
          variant === "pill" && "w-2/5 shrink-0 truncate pl-4",
          variant === "stacked" && "px-4 py-1",
          variant === "table" && "sr-only",
        )}
      >
        {label}
      </label>
      <input id={inputId} className={inputVariants({ variant })} {...props} />
    </div>
  );
}

type NumberFieldProps = Omit<TextFieldProps, "value" | "onChange" | "type"> & {
  value: number;
  onValueChange?(value: number): void;
  /** Figures after the point, once it is left. */
  decimals?: number;
};

/**
 * A figure: what is typed while it is typed, and the number it makes once it is left. It takes no
 * more figures after the point than `decimals`, so what it shows, stores and bills is one number.
 */
function NumberField({ value, onValueChange, decimals = 0, ...props }: NumberFieldProps) {
  const [typed, setTyped] = React.useState<string | null>(null);
  const figure = decimals === 0 ? /^\d*$/ : new RegExp(`^\\d*\\.?\\d{0,${decimals}}$`);

  return (
    <TextField
      inputMode="decimal"
      value={typed ?? value.toFixed(decimals)}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => {
        const text = event.currentTarget.value.replace(",", ".");
        if (!figure.test(text)) return;
        setTyped(text);
        onValueChange?.(Number.parseFloat(text) || 0);
      }}
      onBlur={() => setTyped(null)}
      {...props}
    />
  );
}

export { NumberField, TextField, textFieldVariants };

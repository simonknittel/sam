"use client";

import { CreateMenu } from "@/modules/apps/components/CreateMenu";
import { useCreateItems } from "@/modules/apps/hooks/useCreateItems";
import {
  Button2,
  Button2ColorSchema,
  Button2Variant,
} from "@/modules/common/components/Button2";
import type { ComponentProps } from "react";

interface Props extends Pick<
  ComponentProps<typeof CreateMenu>,
  | "triggerClassName"
  | "side"
  | "positionerClassName"
  | "open"
  | "onOpenChange"
  | "onSelect"
> {
  readonly className?: string;
}

export const Create = ({
  className,
  triggerClassName = "h-full px-6",
  ...menuProps
}: Props) => {
  const items = useCreateItems();

  if (items.length === 0) return null;

  return (
    <div className={className}>
      <CreateMenu
        {...menuProps}
        items={items}
        triggerRender={
          <Button2
            variant={Button2Variant.Secondary}
            colorSchema={Button2ColorSchema.InteractionMuted}
          />
        }
        triggerClassName={triggerClassName}
      />
    </div>
  );
};

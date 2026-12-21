import { getInitials } from "@/lib/helpers/getInitials";
import { avatarImageSrc } from "@/lib/uploads/avatarImageSrc";
import { Avatar, AvatarFallback, AvatarImage } from "@repo/ui/avatar";
import { type ComponentPropsWithoutRef } from "react";

type FursonaAvatarProps = Omit<
  ComponentPropsWithoutRef<typeof Avatar>,
  "asChild" | "children"
> & {
  name?: string;
  alt?: string;
  src?: string | null;
  imageWidth?: number;
};

export default function FursonaAvatar({
  name,
  alt,
  src,
  imageWidth = 96,
  ...props
}: Readonly<FursonaAvatarProps>) {
  return (
    <Avatar {...props}>
      <AvatarImage
        src={avatarImageSrc(src, imageWidth)}
        alt={alt ?? name ?? ""}
      />
      <AvatarFallback>{getInitials(name)}</AvatarFallback>
    </Avatar>
  );
}

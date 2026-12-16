import { notFound } from "next/navigation";
import { KitShowcase } from "@/components/dev/KitShowcase";

export default function DevKitPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }
  return <KitShowcase />;
}

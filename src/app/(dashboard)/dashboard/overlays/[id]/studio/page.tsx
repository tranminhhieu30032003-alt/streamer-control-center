import type { Metadata } from "next";
import { Studio } from "@/components/studio/Studio";

export const metadata: Metadata = { title: "Overlay Studio" };

export default async function StudioPage(props: PageProps<"/dashboard/overlays/[id]/studio">) {
  const { id } = await props.params;
  return <Studio overlayId={id} />;
}

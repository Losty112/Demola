import { getReference } from "@/lib/db/repository";
import { Energy } from "@/components/hospital/pages/Energy";

export const metadata = { title: "Energy · ClearView" };

export default async function Page() {
  return <Energy reference={await getReference()} />;
}

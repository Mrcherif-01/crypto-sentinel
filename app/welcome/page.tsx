import { permanentRedirect } from "next/navigation";

// The landing page now lives at "/". Old links to /welcome keep working.
export default function Welcome() {
  permanentRedirect("/");
}

import { useRouter } from "next/navigation";
import { backButton } from "@/lib/back-button";
import { signOut } from "@/lib/session";
import { askToLeave } from "@/lib/use-back-button";

/** Signs out and goes to the sign-in page. Text not saved on the page is asked about first. */
export function useSignOut() {
  const router = useRouter();
  return () =>
    askToLeave(async () => {
      await signOut();
      backButton().leave(() => router.replace("/login"));
    });
}

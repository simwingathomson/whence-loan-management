import { redirect } from "next/navigation";
import { isStagingDeployment } from "@/lib/deployment-environment";
import LoginForm from "./login-form";

export default function LoginPage() {
  // Send Staging directly to the dashboard.
  if (isStagingDeployment()) {
    redirect("/");
  }

  // Production continues to display the normal employee login.
  return <LoginForm />;
}
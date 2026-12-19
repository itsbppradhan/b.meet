import { redirect } from "next/navigation";

const SignUpPage: React.FC = () => {
  redirect("/sign-in");
}

export default SignUpPage;
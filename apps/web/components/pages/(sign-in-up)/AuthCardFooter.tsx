import { Button } from "@repo/ui/button";

type StepSetter = React.Dispatch<React.SetStateAction<"account" | "fursona">>;

interface AuthCardFooterProps {
  values: {
    email: string;
    password: string;
    confirmPassword: string;
  };
  isLoading: boolean;
  step: string;
  setStep: StepSetter;
  goToFursonaStep: () => void;
  username: string;
}

export default function AuthCardFooter({
  values,
  isLoading,
  step,
  setStep,
  goToFursonaStep,
  username,
}: Readonly<AuthCardFooterProps>) {
  if (step === "account") {
    return (
      <Button
        size="lg"
        variant={"primary"}
        onClick={goToFursonaStep}
        disabled={
          !values.email ||
          !values.password ||
          values.password !== values.confirmPassword
        }
        className="h-12 w-full"
      >
        Next
      </Button>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-4 h-12">
      <Button
        size="lg"
        variant={"accent"}
        onClick={() => setStep("account")}
        className="h-full"
      >
        Back
      </Button>

      <Button
        size="lg"
        type="submit"
        variant={"primary"}
        data-no-page-transition
        disabled={isLoading || username.length < 3}
        className="h-full"
      >
        {isLoading ? "Creating account..." : "Sign up"}
      </Button>
    </div>
  );
}

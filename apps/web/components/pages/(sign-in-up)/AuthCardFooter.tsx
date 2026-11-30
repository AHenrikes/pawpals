import { Button } from "@repo/ui/button";
import { TypographyH4, TypographyP } from "@repo/ui/typography";
import { type FursonaCreate } from "@/types/fursona";

type StepSetter = React.Dispatch<React.SetStateAction<"account" | "fursona">>;

interface AuthCardFooterProps {
  values: { 
    email: string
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
  username
}: Readonly<AuthCardFooterProps>) {
  if (step === "account") {
    return (
      <Button
        size="lg"
        variant={"primary"}
        onClick={goToFursonaStep}
        disabled={!values.email || !values.password || values.password !== values.confirmPassword}
        className="h-12 w-full"
      >
        <TypographyH4>Next</TypographyH4>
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
        <TypographyP>Back</TypographyP>
      </Button>

      <Button
        size="lg"
        type="submit"
        variant={"primary"}
        data-no-page-transition
        disabled={isLoading || username.length < 3}
        className="h-full"
      >
        <TypographyP>
          {isLoading ? "Creating account..." : "Sign up"}
        </TypographyP>
      </Button>
    </div>
  );
}

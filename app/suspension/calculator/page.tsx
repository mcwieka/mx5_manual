import { PageTitle } from "@/components/ui";
import { RateCalculator } from "@/components/suspension/RateCalculator";

export const metadata = { title: "Ride & roll calculator" };

export default function RateCalculatorPage() {
  return (
    <>
      <PageTitle sub="Wheel and ride rates, ride and wheel-hop frequencies, roll stiffness, front roll couple and lateral load transfer distribution.">
        Ride &amp; roll calculator
      </PageTitle>
      <RateCalculator />
    </>
  );
}

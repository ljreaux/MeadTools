// import { useQuery } from "@tanstack/react-query";
import useSteps from "@/hooks/useSteps";
import { Results, PageOne, PageTwo, InfoPage } from "./questions";
import { Button } from "./ui/button";
import { useMeadStyle } from "@/hooks/useMeadStyle";

const stepConfig = [
  {
    key: "Card 0",
    component: <InfoPage />
  },
  {
    key: "Card 1",
    component: <PageOne />
  },
  {
    key: "Card 2",
    component: <PageTwo />
  },
  {
    key: "Results Card",
    component: <Results />
  }
];

function Main() {
  const {
    isMelomel,
    isTraditional,
    isMetheglin,
    isSpecialty,
    isBraggot,
    isHistorical,
    warning
  } = useMeadStyle();

  const steps = stepConfig.map(({ key, component }) => (
    <div key={key}>{component}</div>
  ));

  const { step, next, back, isLast, isFirst, currentStepIndex } =
    useSteps(steps);

  const categoryDefined =
    isTraditional ||
    isMelomel ||
    isMetheglin ||
    isSpecialty ||
    isBraggot ||
    isHistorical;

  const isInfoPage = currentStepIndex === 0;
  const isQuestionsPage = currentStepIndex === 1;

  const canGoNext =
    isInfoPage || // always allow
    (isQuestionsPage && categoryDefined) || // allow if category chosen
    (!isInfoPage && !isQuestionsPage && !isLast && !warning); // allow all middle pages

  return (
    <main className="p-4 flex flex-col gap-4">
      {step}
      <div className="flex gap-4 py-4">
        {isFirst || (
          <Button onClick={back} disabled={isFirst}>
            Back
          </Button>
        )}
        {isLast || (
          <Button onClick={next} disabled={!canGoNext}>
            Next
          </Button>
        )}
      </div>
    </main>
  );
}

export default Main;

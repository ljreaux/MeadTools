import Main from "./Main";
import { MeadStyleProvider } from "./MeadStyleProvider";

export default function LegacyHelper() {
  return (
    <MeadStyleProvider>
      <Main />
    </MeadStyleProvider>
  );
}

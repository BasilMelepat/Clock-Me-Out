import { memo, useEffect } from "react";
import Splash from "./shell/Splash.jsx";
import Header from "./shell/Header.jsx";
import Views from "./shell/Views.jsx";
import { bootApp } from "./boot.js";

// The shell is static markup that app/core.js drives by id, so it renders once and never re-renders.
function AppPage() {
  useEffect(() => { bootApp(); }, []);
  return (
    <>
      <Splash />
      <Header />
      <Views />
    </>
  );
}

export default memo(AppPage);

import "@fontsource/sofia-sans/latin-400.css";
import "@fontsource/sofia-sans/latin-700.css";
import "@fontsource/sofia-sans-extra-condensed/latin-800.css";
import "@fontsource/sofia-sans-extra-condensed/latin-ext-800.css";
import "./styles.css";
import { render } from "preact";
import { App } from "./App.tsx";
render(<App />, document.getElementById("app")!);

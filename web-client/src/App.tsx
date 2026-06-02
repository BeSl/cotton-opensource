import { RouterProvider } from "react-router-dom";
import { router } from "./router";
import { LiquidGlassFilter } from "./components/LiquidGlassFilter";

export default function App() {
  return (
    <>
      <LiquidGlassFilter />
      <RouterProvider router={router} />
    </>
  );
}

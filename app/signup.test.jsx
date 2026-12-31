import { webcrypto } from "node:crypto";
import { TextEncoder } from "node:util";
import { render, screen } from "@testing-library/react";
import Landing from "./page";
import Console from "./console";
import { previewLogin, leave, localSession } from "./preview";
import Access from "./auth";
jest.mock("firebase/auth", () => ({}));
jest.mock("firebase/firestore", () => ({}));
test("landing page routes to sign up, login and sample books", () => {
  render(<Landing />);
  for (const [name, path] of [
    ["Start free trial", "/register"],
    ["Log in", "/login"],
    ["Explore demo", "/demo"],
  ])
    expect(screen.getAllByRole("link", { name })[0].getAttribute("href")).toBe(
      path,
    );
});
test("owner required, company optional at signup", () => {
  render(<Access register />);
  expect(screen.getByLabelText(/Company name/).required).toBe(false);
  expect(screen.getByLabelText("Full name").required).toBe(true);
});
test("browser signup, logout, wrong password and login preserve a clean workspace", async () => {
  Object.defineProperty(globalThis, "crypto", {
    value: webcrypto,
    configurable: true,
  });
  globalThis.TextEncoder = TextEncoder;
  const email = "owner@example.org",
    pass = "sample-password";
  await previewLogin(email, pass, "Sara", "Example Company");
  const scope = localSession();
  expect(scope).toBeTruthy();
  await expect(
    previewLogin(email, pass, "Other", "Other company"),
  ).rejects.toThrow(/already exists/);
  leave();
  expect(localSession()).toBeNull();
  await expect(previewLogin(email, "incorrect")).rejects.toThrow(/Check/);
  await previewLogin(email, pass);
  expect(localSession()).toBe(scope);
  render(<Console prefix={scope} />);
  expect(screen.getByText("Complete company profile")).toBeTruthy();
  expect(screen.getByText("New transaction").disabled).toBe(true);
  expect(screen.getByText("Example Company")).toBeTruthy();
  expect(screen.queryByText("Acme Studios")).toBeNull();
  expect(screen.getByText("No matching records")).toBeTruthy();
});

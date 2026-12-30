jest.mock("firebase/auth", () => ({}));
jest.mock("firebase/firestore", () => ({}));
import { act, render, screen, fireEvent } from "@testing-library/react";
import { Editor } from "./editor";
import { total, forms, seed } from "./model";
import { summary } from "./dashboard";
test("amount includes tax", () =>
  expect(total([{ Rate: "100", Quantity: "2", Tax: "18" }])).toBe(236));
test("net balances", () =>
  expect(summary(seed()).slice(2)).toEqual([288000, 144000]));
test.each(Object.keys(forms))("%s form", (Type) => {
  render(<Editor initial={{ Type }} rows={[]} />);
  expect(screen.getByText("Save")).toBeTruthy();
});
test("customer submission", async () => {
  const save = jest.fn();
  render(
    <Editor
      initial={{ Type: "Customers" }}
      rows={[]}
      save={save}
      close={() => {}}
    />,
  );
  fireEvent.change(screen.getByLabelText("Name *"), {
    target: { value: "Studio" },
  });
  await act(async () => {
    fireEvent.click(screen.getByText("Save"));
  });
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({ Name: "Studio" }),
    false,
  );
});

import Home from "./page";
test("saves a customer across demo sessions", async () => {
  const view = render(<Home />);
  fireEvent.click(screen.getByText("Sales"));
  fireEvent.click(screen.getByText("Customers"));
  fireEvent.click(screen.getByText("New Customer"));
  fireEvent.change(screen.getByLabelText("Name *"), {
    target: { value: "Juniper Ltd" },
  });
  await act(async () => {
    fireEvent.click(screen.getByText("Save"));
  });
  view.unmount();
  render(<Home />);
  fireEvent.click(screen.getByText("Sales"));
  fireEvent.click(screen.getByText("Customers"));
  expect(screen.getByText("Juniper Ltd")).toBeTruthy();
});

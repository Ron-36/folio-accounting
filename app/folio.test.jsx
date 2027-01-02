jest.mock("firebase/auth", () => ({}));
jest.mock("firebase/firestore", () => ({}));
import { act, render, screen, fireEvent } from "@testing-library/react";
import { Editor } from "./editor";
import { total, forms, seed } from "./model";
import { entries } from "./books";
import { statement } from "./operations";
import { summary } from "./dashboard";
test("amount includes tax", () =>
  expect(total([{ Rate: "100", Quantity: "2", Tax: "18" }])).toBe(236));
test("net balances", () =>
  expect(summary(seed()).slice(2)).toEqual([288000, 144000]));
test.each(Object.keys(forms))("%s form", (Type) => {
  render(<Editor initial={{ Type }} rows={[]} />);
  expect(
    screen.getByRole("button", {
      name: /^(Save|Post transaction|Post journal)$/,
    }),
  ).toBeTruthy();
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
  fireEvent.change(screen.getByLabelText("Display name *"), {
    target: { value: "Studio" },
  });
  fireEvent.change(screen.getByLabelText("Place of supply *"), {
    target: { value: "Gujarat" },
  });
  fireEvent.change(screen.getByLabelText("GST treatment *"), {
    target: { value: "Consumer" },
  });
  await act(async () => {
    fireEvent.click(screen.getByText("Save"));
  });
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({ Name: "Studio" }),
    false,
  );
});

import Home from "./console";
test("saves a customer across demo sessions", async () => {
  const view = render(<Home />);
  fireEvent.click(screen.getByText("Sales"));
  fireEvent.click(screen.getByText("Customers"));
  fireEvent.click(screen.getByText("New Customer"));
  fireEvent.change(screen.getByLabelText("Display name *"), {
    target: { value: "Juniper Ltd" },
  });
  fireEvent.change(screen.getByLabelText("Place of supply *"), {
    target: { value: "Gujarat" },
  });
  fireEvent.change(screen.getByLabelText("GST treatment *"), {
    target: { value: "Consumer" },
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
test("switches companies without exposing the previous company's customers", async () => {
  render(<Home />);
  fireEvent.click(screen.getByText("Studio North"));
  fireEvent.change(screen.getByPlaceholderText("New company name"), {
    target: { value: "Isolated Ltd" },
  });
  await act(async () => {
    fireEvent.click(screen.getByText("Create company"));
  });
  fireEvent.click(screen.getByText("Sales"));
  fireEvent.click(screen.getByText("Customers"));
  expect(screen.queryByText("Acme Studios")).toBeNull();
  expect(screen.getByText("Isolated Ltd")).toBeTruthy();
});
test("reports can switch to GST summary", () => {
  render(<Home />);
  fireEvent.click(screen.getByText("Reports"));
  fireEvent.click(screen.getByText("Profit and loss"));
  fireEvent.change(screen.getByLabelText("Financial statement"), {
    target: { value: "GST summary" },
  });
  expect(screen.getByText("IGST")).toBeTruthy();
});
test("customer opening balance agrees across the dashboard, statement and books", () => {
  const customer = {
    Type: "Customers",
    Name: "Lotus",
    Date: "2026-04-01",
    "Opening balance": "123.45",
  };
  expect(summary([customer])[2]).toBe(123.45);
  expect(
    statement([customer], "Customers", "Lotus", "2026-05-01", "2026-05-31"),
  ).toMatchObject({ opening: 12345, balance: 12345 });
  expect(
    entries(customer).map(({ account, value }) => [account, value]),
  ).toEqual([
    ["Receivables", 12345],
    ["Capital", -12345],
  ]);
});

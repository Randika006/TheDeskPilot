import { describe, expect, it } from "vitest";
import { sortByKeywords } from "./keywords";
import { agreement, falseAlarms, likelyRange, middle, percent, urgentCaught, type Labels } from "./scoring";

const label = (category: string, urgency: string) => ({ category, urgency, mood: "calm" });

const people: Labels = new Map([
  [1, label("Bill or payment", "urgent")],
  [2, label("Bill or payment", "urgent")],
  [3, label("Question", "low")],
  [4, label("Question", "high")],
]);
const answers: Labels = new Map([
  [1, label("Bill or payment", "urgent")],
  [3, label("Question", "urgent")],
  [4, label("Bill or payment", "high")],
]); // no answer for ticket 2

describe("scores", () => {
  it("counts a missing answer as wrong", () => {
    expect(agreement(people, answers, "category")).toEqual({ right: 2, total: 4 });
  });

  it("counts urgent tickets caught, and false alarms, separately", () => {
    expect(urgentCaught(people, answers)).toEqual({ right: 1, total: 2 });
    expect(falseAlarms(people, answers)).toEqual({ right: 1, total: 2 });
  });

  it("shows percentages, and nothing when there is nothing to count", () => {
    expect(percent({ right: 2, total: 3 })).toBe("67% (2/3)");
    expect(percent({ right: 0, total: 0 })).toBe("-");
  });

  it("gives a wide range for few tickets and a narrow one for many", () => {
    expect(likelyRange({ right: 8, total: 10 })).toBe("49-94%");
    expect(likelyRange({ right: 80, total: 100 })).toBe("71-87%");
    expect(likelyRange({ right: 10, total: 10 })).toBe("72-100%");
  });

  it("finds the middle value", () => {
    expect(middle([9, 1, 5])).toBe(5);
    expect(middle([1, 2, 3, 100])).toBe(2.5);
  });
});

describe("the keyword rule", () => {
  it("sorts simple messages", () => {
    expect(sortByKeywords("URGENT: my internet is down")).toMatchObject({ category: "Service not working", urgency: "urgent" });
    expect(sortByKeywords("Why is my bill higher?")).toMatchObject({ category: "Bill or payment" });
    expect(sortByKeywords("What time do you open?")).toEqual({ category: "Question", urgency: "low", mood: "calm" });
  });
});

const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { loadBrowserScript } = require("../helpers/browser-script");

const fixedNow = "2026-11-29T12:00:00.000Z";
class FixedDate extends Date {
  constructor(...args) { super(...(args.length ? args : [fixedNow])); }
  static now() { return new Date(fixedNow).getTime(); }
}

function setup() {
  const filters = {
    query: "",
    location: "",
    types: [],
    arrangements: [],
    levels: [],
    category: "",
    sort: "newest",
  };
  const jobs = [
    {
      id: "frontend",
      title: "Frontend Developer",
      company: "Acme",
      description: "Build accessible interfaces",
      tags: ["JavaScript", "QA"],
      location: "Montréal, QC",
      type: "Full-time",
      arrangement: "Hybrid",
      level: "Entry level",
      category: "Technology",
      status: "Open",
      deadline: "2026-12-10",
      min: 60000,
      max: 80000,
      createdAt: "2026-11-28T12:00:00.000Z",
    },
    {
      id: "designer",
      title: "Product Designer",
      company: "Northline",
      description: "Research and prototype",
      tags: ["Figma"],
      location: "Toronto, ON",
      type: "Contract",
      arrangement: "Remote",
      level: "Mid level",
      category: "Design",
      status: "Open",
      deadline: "2026-12-01",
      min: 70000,
      max: 95000,
      createdAt: "2026-11-25T12:00:00.000Z",
    },
    {
      id: "closed",
      title: "Closed Developer Role",
      company: "Old Co",
      description: "No longer available",
      tags: ["JavaScript"],
      location: "Montréal, QC",
      type: "Full-time",
      arrangement: "Hybrid",
      level: "Entry level",
      category: "Technology",
      status: "Closed",
      deadline: "2026-12-20",
      min: 100000,
      max: 120000,
      createdAt: "2026-11-29T12:00:00.000Z",
    },
    {
      id: "expired",
      title: "Expired Data Role",
      company: "Archive Co",
      description: "Expired",
      tags: ["SQL"],
      location: "Toronto, ON",
      type: "Full-time",
      arrangement: "On-site",
      level: "Senior level",
      category: "Technology",
      status: "Open",
      deadline: "2026-11-28",
      min: 110000,
      max: 130000,
      createdAt: "2026-11-20T12:00:00.000Z",
    },
  ];
  const scope = vm.createContext({ Date: FixedDate });
  const { filteredJobs } = loadBrowserScript(scope, "features/jobs.js", "CareerConnectJobs");
  return { filters, run: () => Array.from(filteredJobs(jobs, filters), job => job.id) };
}

test("final regression: job search is accent-insensitive and excludes closed or expired postings", () => {
  const search = setup();
  assert.deepEqual(search.run(), ["frontend", "designer"]);
  search.filters.query = "q & a";
  search.filters.location = "Montreal";
  assert.deepEqual(search.run(), ["frontend"]);
  search.filters.query = "northline";
  search.filters.location = "Toronto";
  assert.deepEqual(search.run(), ["designer"]);
});

test("final regression: job filters combine type, workplace, level and category", () => {
  const search = setup();
  Object.assign(search.filters, {
    types: ["Contract"],
    arrangements: ["Remote"],
    levels: ["Mid level"],
    category: "Design",
  });
  assert.deepEqual(search.run(), ["designer"]);
  search.filters.category = "Technology";
  assert.deepEqual(search.run(), []);
});

test("final regression: job sorting supports newest, salary and closing date", () => {
  const search = setup();
  assert.deepEqual(search.run(), ["frontend", "designer"]);
  search.filters.sort = "salary";
  assert.deepEqual(search.run(), ["designer", "frontend"]);
  search.filters.sort = "deadline";
  assert.deepEqual(search.run(), ["designer", "frontend"]);
});

export const mainCalcs = [
  {
    path: "/",
    label: "calculators.recipes"
  },
  {
    path: "/nute-calc",
    label: "calculators.nutes"
  },
  {
    path: "/stabilizers",
    label: "calculators.extraCalcs.stabilizers"
  },
  {
    path: "/public-recipes",
    label: "publicRecipes.title"
  }
];

export const extraCalculatorLinks = [
  {
    path: "/extra-calcs",
    label: "calculators.extraCalcs.abv"
  },
  {
    path: "/extra-calcs/brix",
    label: "calculators.extraCalcs.brix"
  },
  {
    path: "/extra-calcs/estimated-og",
    label: "calculators.extraCalcs.estOG"
  },
  {
    path: "/extra-calcs/bench-trials",
    label: "calculators.extraCalcs.benchTrials"
  },
  {
    path: "/extra-calcs/sulfite",
    label: "sulfiteHeading"
  },
  {
    path: "/extra-calcs/sorbate",
    label: "sorbateHeading"
  },
  {
    path: "/extra-calcs/refractometer-correction",
    label: "calculators.extraCalcs.refractometer"
  },
  {
    path: "/extra-calcs/temperature-correction",
    label: "calculators.extraCalcs.tempCorrection"
  },
  {
    path: "/extra-calcs/blending",
    label: "calculators.extraCalcs.blending"
  },
  {
    path: "/extra-calcs/priming-sugar",
    label: "primingSugarHeading"
  },
  {
    path: "/extra-calcs/bottling",
    label: "calculators.extraCalcs.bottling"
  },
  {
    path: "/juice",
    label: "additionalLinks.juice"
  }
];

export const extraLinks = [
  {
    path: "/about",
    label: "additionalLinks.about"
  },
  {
    path: "/release-notes",
    label: "additionalLinks.releaseNotes"
  },
  {
    path: "/contact",
    label: "additionalLinks.contact"
  },
  {
    path: "/taplist",
    label: "additionalLinks.taplist"
  },
  {
    path: "/yeasts",
    label: "yeasts"
  },
  {
    path: "/tutorial",
    label: "additionalLinks.tutorial"
  },
  ...(process.env.NEXT_PUBLIC_DOCS_ENABLED === "true"
    ? [
        {
          path: "https://docs.meadtools.com",
          label: "additionalLinks.docs",
          external: true
        }
      ]
    : []),
  {
    path: "https://wiki.meadtools.com",
    label: "additionalLinks.wiki",
    external: true
  },
  {
    path: "https://style-help.meadtools.com",
    label: "additionalLinks.bjcpStyleHelper",
    external: true
  },
  {
    path: "/recipe-building",
    label: "additionalLinks.recipeBuilderDocs"
  }
];

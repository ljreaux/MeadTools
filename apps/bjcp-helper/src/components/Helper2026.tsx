import {
  cloneElement,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactElement,
  type ReactNode
} from "react";
import {
  ExternalLink,
  MessageCircle,
  Plus,
  RefreshCw,
  Check,
  Link2,
  RotateCcw,
  X
} from "lucide-react";
import {
  classifyMead,
  describeMead,
  initialMead,
  type Mead2026
} from "@/lib/mead2026/classify";
import {
  ingredientGroups,
  ingredients as bundledIngredients,
  polishVarieties,
  polishVariety,
  type PolishVariety,
  styles,
  styleLink,
  type IngredientGroup
} from "@/lib/mead2026/styles";
import { useIngredients2026 } from "@/hooks/useIngredients2026";
import {
  ingredientNameKey,
  searchRedirect
} from "@/lib/mead2026/ingredients";
import { useChatLauncher } from "@/hooks/useChatLauncher";
import {
  loadSavedMead,
  readSharedMead,
  saveMead,
  shareUrl
} from "@/lib/mead2026/persist";
import { cn } from "@/lib/utils";
import { Skeleton } from "./ui/skeleton";
import { Button } from "./ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription
} from "./ui/card";
import {
  Field as FormField,
  FieldDescription,
  FieldLabel,
  FieldLegend,
  FieldSet
} from "./ui/field";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { Checkbox } from "./ui/checkbox";
import { Label } from "./ui/label";
import { Badge } from "./ui/badge";
import { CompetitionEntry } from "./CompetitionEntry";
import { HelpTooltip } from "./HelpTooltip";
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent
} from "./ui/accordion";
import { ScrollArea } from "./ui/scroll-area";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem
} from "./ui/select";

type ControlProps = { id?: string; "aria-describedby"?: string };

function Field({
  label,
  children,
  hint,
  description
}: {
  label: string;
  children: ReactElement<ControlProps>;
  hint?: string;
  description?: ReactNode;
}) {
  const id = useId();
  const describedBy = [
    hint && `${id}-hint`,
    description && `${id}-description`
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <FormField>
      <div className="flex min-h-7 items-center gap-1">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {hint && (
          <HelpTooltip label={label} descriptionId={`${id}-hint`}>
            {hint}
          </HelpTooltip>
        )}
      </div>
      {cloneElement(children, {
        id,
        "aria-describedby": describedBy || undefined
      })}
      {description && (
        <FieldDescription id={`${id}-description`}>
          {description}
        </FieldDescription>
      )}
    </FormField>
  );
}

function OptionSelect({
  id,
  children,
  value,
  onValueChange,
  ...props
}: ControlProps & {
  children: ReactNode;
  value: string;
  onValueChange: (value: string) => void;
}) {
  return (
    <Select
      value={value || "unspecified"}
      onValueChange={(value) =>
        onValueChange(value === "unspecified" ? "" : value)
      }
    >
      <SelectTrigger id={id} className="w-full min-w-0" {...props}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>{children}</SelectContent>
    </Select>
  );
}

function Choice({
  label,
  value,
  options,
  onChange,
  hint,
  description
}: {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
  hint?: string;
  description?: ReactNode;
}) {
  return (
    <Field label={label} hint={hint} description={description}>
      <OptionSelect value={value} onValueChange={onChange}>
        {options.map((option) => (
          <SelectItem key={option} value={option}>
            {option}
          </SelectItem>
        ))}
      </OptionSelect>
    </Field>
  );
}

const characterOptions = [
  {
    value: "regular",
    title: "Standard",
    description: "Ordinary honey character."
  },
  {
    value: "bochet",
    title: "Bochet",
    description: "Noticeable caramelized honey."
  },
  {
    value: "polish",
    title: "Polish mead",
    description: "Czwórniak, Trójniak, Dwójniak, or Półtorak."
  }
] as const satisfies readonly {
  value: Mead2026["character"];
  title: string;
  description: string;
}[];

function CharacterChoice({
  value,
  onChange
}: {
  value: Mead2026["character"];
  onChange: (value: Mead2026["character"]) => void;
}) {
  const name = useId();

  return (
    <FieldSet className="gap-3">
      <FieldLegend variant="label" className="mb-0">
        Mead type
      </FieldLegend>
      <div className="grid gap-2 sm:grid-cols-3">
        {characterOptions.map((option) => (
          <label
            key={option.value}
            className="flex cursor-pointer flex-col gap-1 rounded-lg border p-3 text-sm transition-colors hover:bg-accent/50 has-checked:border-primary has-checked:bg-primary/10 has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50"
          >
            <span className="flex items-center gap-2 font-medium">
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={value === option.value}
                onChange={() => onChange(option.value)}
                className="size-4 accent-primary"
              />
              {option.title}
            </span>
            <span className="pl-6 text-xs leading-relaxed text-muted-foreground">
              {option.description}
            </span>
          </label>
        ))}
      </div>
      {value === "bochet" && (
        <FieldDescription>
          Bochet needs noticeable caramelized honey character. Any fruit or
          spices should support it, not dominate. Describe other combinations as
          experimental below.
        </FieldDescription>
      )}
    </FieldSet>
  );
}

function PolishVarietyTable({ selected }: { selected: string }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-left text-xs">
        <caption className="sr-only">Polish mead varieties</caption>
        <thead className="bg-muted/50 text-muted-foreground">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">
              Variety
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Honey : water
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Min. age
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              ABV
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Typical sweetness
            </th>
          </tr>
        </thead>
        <tbody>
          {(
            Object.entries(polishVarieties) as [
              PolishVariety,
              (typeof polishVarieties)[PolishVariety]
            ][]
          ).map(([name, v]) => (
            <tr
              key={name}
              aria-current={name === selected || undefined}
              className="border-t aria-current:bg-primary/10 aria-current:font-medium"
            >
              <th scope="row" className="px-3 py-2 font-medium">
                {name}
              </th>
              <td className="px-3 py-2">{v.ratio}</td>
              <td className="px-3 py-2">{v.minAge}</td>
              <td className="px-3 py-2">{v.abv}</td>
              <td className="px-3 py-2">{v.sweetness}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// localStorage access itself throws when storage is blocked.
const browserStorage = () => {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
};

export function Helper2026() {
  const {
    data: sharedIngredients,
    isPending,
    isError,
    refetch
  } = useIngredients2026();
  const ingredients = sharedIngredients ?? bundledIngredients;

  // A shared link wins over the mead saved in this browser; the saved one
  // stays restorable until the brewer edits or starts over.
  const [initial] = useState(() => {
    const saved = loadSavedMead(browserStorage());
    const shared = readSharedMead(window.location.hash);
    return { mead: shared ?? saved ?? initialMead, shared: !!shared, saved };
  });
  const [mead, setMead] = useState<Mead2026>(initial.mead);
  const [linkNotice, setLinkNotice] = useState<{ restore: Mead2026 | null } | null>(
    initial.shared ? { restore: initial.saved } : null
  );
  const [shareStatus, setShareStatus] = useState("");

  useEffect(() => {
    if (initial.shared)
      history.replaceState(
        history.state,
        "",
        window.location.pathname + window.location.search
      );
  }, [initial.shared]);

  useEffect(() => saveMead(browserStorage(), mead), [mead]);

  useEffect(() => {
    if (!shareStatus) return;
    const timer = setTimeout(() => setShareStatus(""), 4000);
    return () => clearTimeout(timer);
  }, [shareStatus]);

  const copyShareLink = async () => {
    const url = shareUrl(mead, window.location);
    try {
      await navigator.clipboard.writeText(url);
      setShareStatus("Link copied.");
    } catch {
      history.replaceState(history.state, "", url);
      setShareStatus("Couldn’t copy. The link is in the address bar.");
    }
  };
  const [search, setSearch] = useState("");
  const [customName, setCustomName] = useState("");
  const [customGroup, setCustomGroup] = useState<IngredientGroup>("fruit");
  const [entryKey, setEntryKey] = useState(0);
  const openChat = useChatLauncher();
  const listId = useId();
  const styleCardRef = useRef<HTMLDivElement>(null);
  const [styleCardVisible, setStyleCardVisible] = useState(true);

  useEffect(() => {
    const card = styleCardRef.current;
    if (!card || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) =>
      setStyleCardVisible(entry.isIntersecting)
    );
    observer.observe(card);
    return () => observer.disconnect();
  }, []);

  const update = <K extends keyof Mead2026>(key: K, value: Mead2026[K]) => {
    setMead((previous) => ({ ...previous, [key]: value }));
  };

  const result = classifyMead(mead);
  const title = `${result.code}. ${styles[result.code].name}`;
  const polish = result.base === "M4C";
  const variety = polishVariety(mead.polishVariety);
  const filtered = ingredients.filter((i) =>
    `${i.name} ${ingredientGroups[i.group]}`
      .toLowerCase()
      .includes(search.trim().toLowerCase())
  );
  const grouped = (Object.keys(ingredientGroups) as IngredientGroup[])
    .map((group) => ({
      group,
      items: filtered.filter((i) => i.group === group)
    }))
    .filter(({ items }) => items.length > 0);
  const redirect = searchRedirect(search);
  const isSelected = (name: string) =>
    mead.ingredients.some(
      (i) => ingredientNameKey(i.name) === ingredientNameKey(name)
    );
  const removeIngredient = (name: string) =>
    update(
      "ingredients",
      mead.ingredients.filter(
        (i) => ingredientNameKey(i.name) !== ingredientNameKey(name)
      )
    );

  const addIngredient = (name: string, group: IngredientGroup) => {
    if (
      !name.trim() ||
      mead.ingredients.some(
        (i) => ingredientNameKey(i.name) === ingredientNameKey(name)
      )
    )
      return;

    update("ingredients", [...mead.ingredients, { name: name.trim(), group }]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">What’s in your mead?</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Describe the ingredients and character of the finished mead. Your
            suggested style and entry information update as you go.
          </p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => void copyShareLink()}>
              {shareStatus === "Link copied." ? (
                <Check size={15} aria-hidden="true" />
              ) : (
                <Link2 size={15} aria-hidden="true" />
              )}
              {shareStatus === "Link copied." ? "Link copied" : "Copy link"}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setMead(initialMead);
                setSearch("");
                setCustomName("");
                setCustomGroup("fruit");
                setEntryKey((key) => key + 1);
                setLinkNotice(null);
              }}
            >
              <RotateCcw size={15} /> Start over
            </Button>
          </div>
          <p role="status" className="text-xs text-muted-foreground">
            {shareStatus && shareStatus !== "Link copied."
              ? shareStatus
              : "Saved in this browser."}
          </p>
        </div>
      </div>
      {linkNotice && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/40 bg-primary/10 p-3 text-sm"
        >
          <span>Opened a mead from a shared link.</span>
          <div className="flex gap-2">
            {linkNotice.restore && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setMead(linkNotice.restore!);
                  setEntryKey((key) => key + 1);
                  setLinkNotice(null);
                }}
              >
                Restore my previous mead
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label="Dismiss"
              onClick={() => setLinkNotice(null)}
            >
              <X size={14} aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Card aria-labelledby="ingredients-title">
            <CardHeader>
              <CardTitle id="ingredients-title">1. Ingredients</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {isError && (
                <div
                  role="status"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed p-3 text-sm text-muted-foreground"
                >
                  <span>
                    Couldn’t load the full ingredient list, so a shorter
                    built-in list is shown. Custom ingredients still work.
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void refetch()}
                  >
                    <RefreshCw className="size-4" /> Retry
                  </Button>
                </div>
              )}

              <Field
                label="Search ingredients"
                description="Honey and water are assumed. Use culinary groupings: mango is stone fruit; citrus zest, coconut, and nuts are spices; rhubarb and chile peppers are vegetables."
                hint="Omit neutral processing aids, tea used only for tannin, and spices that can’t be perceived. Noticeable table salt counts as a spice. Choose caramelized honey and spirit-soaked wood under Process & character."
              >
                <Input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Try pear, vanilla, or pumpkin…"
                />
              </Field>
              <ScrollArea className="h-72 rounded-lg border">
                <div className="space-y-4 p-4 pt-0">
                  {isPending ? (
                    <div
                      role="status"
                      aria-label="Loading shared ingredients"
                      className="grid grid-cols-2 gap-3 pt-4"
                    >
                      {Array.from({ length: 12 }, (_, index) => (
                        <Skeleton key={index} className="h-5 w-full" />
                      ))}
                    </div>
                  ) : (
                    grouped.map(({ group, items }) => (
                      <div
                        key={group}
                        role="group"
                        aria-labelledby={`${listId}-${group}`}
                      >
                        <p
                          id={`${listId}-${group}`}
                          className="sticky top-0 z-10 bg-card pt-4 pb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase"
                        >
                          {ingredientGroups[group]}
                        </p>
                        <div className="grid grid-cols-2 gap-3">
                          {items.map((ingredient) => (
                            <Label
                              key={ingredient.name}
                              className="items-start leading-relaxed"
                            >
                              <Checkbox
                                checked={isSelected(ingredient.name)}
                                onCheckedChange={(checked) =>
                                  checked === true
                                    ? addIngredient(
                                        ingredient.name,
                                        ingredient.group
                                      )
                                    : removeIngredient(ingredient.name)
                                }
                              />
                              {ingredient.name}
                            </Label>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                  {!isPending && !filtered.length && (
                    <p
                      role="status"
                      className="pt-4 text-sm leading-relaxed text-muted-foreground"
                    >
                      {redirect
                        ? `${redirect} Otherwise, add it below as a custom ingredient.`
                        : "No match. Add it below as a custom ingredient and choose its group."}
                    </p>
                  )}
                </div>
              </ScrollArea>
              {mead.ingredients.length > 0 && (
                <ul
                  className="flex flex-wrap gap-2"
                  aria-label="Selected ingredients"
                >
                  {mead.ingredients.map((ingredient) => (
                    <li key={ingredient.name}>
                      <Badge
                        variant="outline"
                        className="max-w-full gap-2 whitespace-normal rounded-lg py-1 pl-3"
                      >
                        <span>
                          {ingredient.name}{" "}
                          <span className="text-muted-foreground">
                            · {ingredientGroups[ingredient.group]}
                          </span>
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${ingredient.name}`}
                          className="size-6"
                          onClick={() => removeIngredient(ingredient.name)}
                        >
                          <X size={14} />
                        </Button>
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
              <form
                className="grid gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  addIngredient(customName, customGroup);
                  setCustomName("");
                }}
              >
                <Field label="Custom ingredient">
                  <Input
                    value={customName}
                    onChange={(event) => setCustomName(event.target.value)}
                    placeholder="Ingredient or specific fruit variety"
                  />
                </Field>
                <div className="flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <Field label="Ingredient group">
                      <OptionSelect
                        value={customGroup}
                        onValueChange={(value) =>
                          setCustomGroup(value as IngredientGroup)
                        }
                      >
                        {Object.entries(ingredientGroups).map(
                          ([value, label]) => (
                            <SelectItem key={value} value={value}>
                              {label}
                            </SelectItem>
                          )
                        )}
                      </OptionSelect>
                    </Field>
                  </div>
                  <Button type="submit" disabled={!customName.trim()}>
                    <Plus size={16} /> Add
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
          <Card aria-labelledby="character-title">
            <CardHeader>
              <CardTitle id="character-title">2. Process & character</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <CharacterChoice
                value={mead.character}
                onChange={(value) => update("character", value)}
              />
              {mead.character === "polish" && (
                <>
                  <Field
                    label="Polish variety"
                    description="The variety sets strength and carbonation (still). Choosing one also fills in its typical sweetness, which you can change."
                    hint="Fortifying with distilled spirits is allowed. Fruit juice, spices, and hops are traditional; fruit juice replaces at least 30% of the water. Nontraditional ingredients or other honey-to-water ratios belong in M4F."
                  >
                    <OptionSelect
                      value={mead.polishVariety}
                      onValueChange={(value) => {
                        const variety = polishVariety(value);
                        setMead((previous) => ({
                          ...previous,
                          polishVariety: value,
                          sweetness: variety?.sweetness ?? previous.sweetness
                        }));
                      }}
                    >
                      <SelectItem value="unspecified">
                        Select a variety…
                      </SelectItem>
                      {Object.keys(polishVarieties).map((v) => (
                        <SelectItem key={v} value={v}>
                          {v}
                        </SelectItem>
                      ))}
                    </OptionSelect>
                  </Field>
                  <PolishVarietyTable selected={mead.polishVariety} />
                </>
              )}
              <Field
                label="Wood & barrel character"
                description="Noticeable wood must be declared in any style. Above a background level, the entry moves to Wood-Aged or Barrel-Aged Mead."
              >
                <OptionSelect
                  value={mead.aging}
                  onValueChange={(value) =>
                    update("aging", value as Mead2026["aging"])
                  }
                >
                  <SelectItem value="none">
                    No noticeable wood character
                  </SelectItem>
                  <SelectItem value="background">
                    Background wood — keep the base style
                  </SelectItem>
                  <SelectItem value="wood">
                    Wood character above background
                  </SelectItem>
                  <SelectItem value="barrel">
                    Noticeable wood AND prior barrel contents
                  </SelectItem>
                </OptionSelect>
              </Field>
              {mead.aging !== "none" && (
                <Field label="Wood / barrel type">
                  <Input
                    value={mead.wood}
                    onChange={(event) => update("wood", event.target.value)}
                    placeholder="e.g., French oak, medium toast"
                  />
                </Field>
              )}
              {mead.aging === "barrel" && (
                <Field label="Prior barrel contents">
                  <Input
                    value={mead.barrelContents}
                    onChange={(event) =>
                      update("barrelContents", event.target.value)
                    }
                    placeholder="e.g., bourbon, red wine, maple syrup"
                  />
                </Field>
              )}
              <Field
                label="Experimental ingredients or process"
                description="Leave blank if an established style fits."
                hint="Describe alternative sugars, souring, icing, smoke, non-traditional yeasts or bacteria, a historical style other than Polish, nontraditional Polish ingredients, or other unusual combinations. Hops alone are experimental; braggot and traditional Polish mead allow them."
              >
                <Textarea
                  rows={3}
                  value={mead.experimental}
                  onChange={(event) =>
                    update("experimental", event.target.value)
                  }
                  placeholder="What makes this mead experimental?"
                />
              </Field>
            </CardContent>
          </Card>
          <Card aria-labelledby="entry-title">
            <CardHeader>
              <CardTitle id="entry-title">3. Entry details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Choice
                label="Perceived sweetness"
                value={mead.sweetness}
                options={["Dry", "Semi-Sweet", "Sweet"]}
                onChange={(value) =>
                  update("sweetness", value as Mead2026["sweetness"])
                }
                hint="These are BJCP’s three guideline levels. Choose by taste, not final gravity alone. Competition forms may use more sweetness choices; use their definitions."
                description={
                  polish && variety
                    ? `Typical for ${mead.polishVariety}: ${variety.sweetness} (FG ${variety.fg}). Polish mead still requires declaring the perceived sweetness.`
                    : undefined
                }
              />
              {polish ? (
                <p className="rounded-lg bg-muted/50 p-3 text-sm leading-relaxed text-muted-foreground">
                  {variety
                    ? `Strength and carbonation come from the variety: ${mead.polishVariety}, ${variety.abv} ABV, still.`
                    : "Strength and carbonation come from the Polish variety. Select one under Process & character."}
                </p>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Choice
                    label="Carbonation"
                    value={mead.carbonation}
                    options={["Still", "Pétillant", "Sparkling"]}
                    onChange={(value) =>
                      update("carbonation", value as Mead2026["carbonation"])
                    }
                  />
                  <Choice
                    label="Strength"
                    value={mead.strength}
                    options={["Hydromel", "Standard", "Sack"]}
                    onChange={(value) =>
                      update("strength", value as Mead2026["strength"])
                    }
                    hint="Hydromel 3.5–7.5%; Standard 7.5–14%; Sack 14–18% ABV. Use the finished mead’s ABV when a competition form requires a selection."
                  />
                </div>
              )}

              <Field label="Honey varieties (optional)">
                <Input
                  value={mead.honey}
                  onChange={(event) => update("honey", event.target.value)}
                  placeholder="e.g., orange blossom, wildflower"
                />
              </Field>
              {mead.ingredients.some(
                (i) => i.group === "spice" || i.group === "vegetable"
              ) && (
              <Field
                label="Spicy heat, if present"
                description="For chile or other spicy-hot meads. BJCP asks for the heat level so judges can taste entries from mildest to hottest."
              >
                <OptionSelect
                  value={mead.heat}
                  onValueChange={(value) => update("heat", value)}
                >
                  <SelectItem value="unspecified">No spicy heat</SelectItem>
                  {["Mild", "Medium", "Hot"].map((v) => (
                    <SelectItem key={v} value={v}>
                      {v}
                    </SelectItem>
                  ))}
                </OptionSelect>
              </Field>
              )}
              <Field
                label="Potential allergens"
                hint="List potential allergens even if judges can’t perceive them. The 2026 guidelines say not to repeat ingredients already declared or required by the style, such as malt in a braggot. Follow your competition’s form if it asks otherwise."
              >
                <Input
                  value={mead.allergens}
                  onChange={(event) => update("allergens", event.target.value)}
                  placeholder="e.g., tree nuts, milk / lactose, gluten"
                />
              </Field>
            </CardContent>
          </Card>
        </div>
        <aside
          className="space-y-5 lg:sticky lg:top-6"
          aria-label="Style recommendation"
        >
          <Card ref={styleCardRef} className="gap-0 overflow-hidden pt-0">
            <CardHeader className="border-b bg-primary/10 p-6">
              <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                Suggested style · BJCP 2026
              </p>
              <CardTitle className="my-3 text-2xl">{title}</CardTitle>
              <CardDescription className="leading-relaxed">
                {styles[result.code].description}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 pt-6">
              <div>
                <h4 className="font-semibold">Why this fits</h4>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {result.reason}
                </p>
              </div>
              {result.code !== result.base && (
                <p className="text-sm">
                  Base: {result.base}. {styles[result.base].name}
                </p>
              )}
              <a
                href={styleLink(result.code)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm font-semibold underline"
              >
                Read the official style <ExternalLink size={14} />
              </a>
              <div className="space-y-2 border-t pt-4">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => openChat(describeMead(mead, result))}
                >
                  <MessageCircle size={15} aria-hidden="true" /> Ask about
                  this mead
                </Button>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Opens chat with your selections filled in. Nothing is sent
                  until you press Send.
                </p>
              </div>
            </CardContent>
          </Card>
          <CompetitionEntry key={entryKey} mead={mead} result={result} />

          <Accordion
            type="single"
            collapsible
            className="rounded-xl border px-5"
          >
            <AccordionItem value="changes" className="border-0">
              <AccordionTrigger>What changed from 2015?</AccordionTrigger>
              <AccordionContent>
                <ul className="mt-4 list-disc space-y-2 pl-4 text-muted-foreground">
                  <li>Cyser includes pears and quince.</li>
                  <li>M2E is now Other Fruit Mead.</li>
                  <li>
                    M3A is Metheglin; M3B is Vegetable Mead; Fruit and Spice
                    Mead moves to M3C.
                  </li>
                  <li>
                    Bochet, Polish Mead, Wood-Aged Mead, and Barrel-Aged Mead
                    have dedicated styles.
                  </li>
                  <li>
                    Experimental Mead moves to M4F; other historical styles go
                    here.
                  </li>
                </ul>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </aside>
      </div>
      <div
        className={cn(
          "fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 backdrop-blur lg:hidden",
          styleCardVisible && "hidden"
        )}
      >
        <button
          type="button"
          className="flex min-h-16 w-full flex-col justify-center px-4 pr-28 text-left"
          onClick={() =>
            styleCardRef.current?.scrollIntoView({
              behavior: "smooth",
              block: "start"
            })
          }
        >
          <span className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
            Suggested style
          </span>
          <span className="truncate font-semibold">{title}</span>
        </button>
      </div>
    </div>
  );
}

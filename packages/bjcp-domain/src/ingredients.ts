import type { BjcpCatalog, BjcpCatalogRow } from "./schemas";

const key = (name: string) => name.normalize("NFKC").trim().toLowerCase();
// Deliberately explicit: juice and zest, peppercorn and chile, and pear and
// cactus pear must never be collapsed by fuzzy matching or generic stemming.
const aliases: Record<string, string> = {
    "sour cherry": "Tart Cherry", "sour cherries": "Tart Cherry", "tart cherries": "Tart Cherry",
    "apple cider": "Apple", "apple juice": "Apple", "apples": "Apple",
    "red wine grapes": "Red Grape", "cabernet sauvignon grape juice": "Red Grape",
    "mangoes": "Mango", "mangos": "Mango", "peaches": "Peach",
    "strawberries": "Strawberry", "raspberries": "Raspberry", "blueberries": "Blueberry", "blackberries": "Blackberry",
    "roasted coffee beans": "Coffee", "coffee beans": "Coffee",
    "earl grey tea": "Black Tea", "vanilla beans": "Vanilla", "cacao nibs": "Chocolate",
    "cloves": "Clove", "fresh ginger": "Ginger", "fresh basil": "Basil",
    "jalapeño": "Jalapeno", "jalapeños": "Jalapeno",
    "lime juice": "Lime", "blood orange juice": "Orange",
};

export function findBjcpIngredient(name: string, catalog: BjcpCatalog): BjcpCatalogRow[] {
    const query = key(name);
    const exact = catalog.ingredients.filter(row => [row.label, row.value].some(value => value && key(value) === query));
    if (exact.length) return exact;
    const alias = aliases[query];
    return alias ? catalog.ingredients.filter(row => row.label && key(row.label) === key(alias)) : [];
}

export function searchBjcpIngredients(query: string, catalog: BjcpCatalog, limit = 10): BjcpCatalogRow[] {
    const exact = findBjcpIngredient(query, catalog);
    const normalized = key(query);
    const rest = catalog.ingredients.filter(row => [row.label, row.value].some(value => value && key(value).includes(normalized)));
    return [...new Map([...exact, ...rest].map(row => [row.id, row])).values()].slice(0, limit);
}

/** Reviewed noncatalog addition; do not manufacture a database UUID for it. */
export const isLactose = (name: string) => ["lactose", "milk sugar"].includes(key(name));

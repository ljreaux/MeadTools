# Import and export stock

Open [Inventory](https://meadtools.com/account/inventory) on the web. To move bottle counts, categories and locations together, use a collection workbook. If you have your own spreadsheet of ingredients, [import a consumables list](transfers.md#bring-in-a-consumables-list). Export your current stock before importing.

## Move a collection

1. Open **Inventory → Import & export collection**. Download the current workbook or a blank template.
2. Keep every sheet and header, even for empty sheets. Use literal values and decimal points. Group multiple bottle sizes by repeating the same Mead key. Give each stock row a distinct key.
3. Review quantities, bottle sizes, category assignments and storage locations in the preview. Fix any errors in the workbook before confirming.
4. Check the resulting balances and history.

> A collection import adds new entries even when names match. Importing the same workbook again can duplicate stock.

The workbook covers active stock and organization. It leaves out equipment, archived items, adjustment history and brew links. See the [sheet definitions and limits](../developer/inventory-transfers.md).

## Bring in a consumables list

For CSV or XLSX, choose **Consumables → Import & export consumables**. Select the sheet and header row, map the columns and check number formats and units. Review catalog matches and any proposed updates against your existing items. Exclude rows you do not intend to import. A matching name alone is insufficient evidence that an existing item should be changed.

If the file fails inspection, try the blank template with a few representative rows. Keep formulas and external workbook links out of a collection workbook. Premium is required for inspection and import.

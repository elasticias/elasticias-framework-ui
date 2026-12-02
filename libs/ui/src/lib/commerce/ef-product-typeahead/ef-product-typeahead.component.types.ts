/** Emitted when the user picks a product (with its active variant) from the menu. */
export interface ProductTypeaheadSelection {
  product: Record<string, unknown>;
  variant: Record<string, unknown> | null;
  unitPrice: number;
}

/** A run of result-label text, flagged when it matches the current query. */
export interface HighlightSegment {
  text: string;
  mark: boolean;
}

/** Internal view-model for one result row. */
export interface ProductTypeaheadRow {
  key: string;
  product: Record<string, unknown>;
  label: string;
  variants: Record<string, unknown>[];
  segments: HighlightSegment[];
  /**
   * What matched when the label did not: the shop title or an original name, shown under the label so the row
   * says why it is there. Absent when the label itself matched. With `rowCaption`, the caption instead, always.
   */
  hint?: HighlightSegment[];
}

/** A second line for a result row (`rowCaption`), from its product and, in expanded mode, its variant. */
export type EfProductRowCaption = (
  product: Record<string, unknown>,
  variant?: Record<string, unknown>,
) => string | null | undefined;

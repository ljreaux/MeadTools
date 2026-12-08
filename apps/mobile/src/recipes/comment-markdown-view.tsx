import type { ListItem, PhrasingContent, RootContent, Table } from "mdast";
import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { AccessibilityInfo, Linking, Platform, ScrollView, StyleSheet, Text, View, type StyleProp, type TextStyle } from "react-native";
import { useTranslation } from "react-i18next";

import { radii, spacing, typography } from "@meadtools/design-tokens";

import { useThemeColors } from "@/hooks/useThemeColors";

import { commentLinkDefinitions, hasSpoiler, parseCommentMarkdown, safeCommentLink, spoilerMask } from "./comment-markdown";

const MONO = Platform.select({ ios: "Menlo", default: "monospace" });

/**
 * A comment's Markdown, drawn with React Native text: headings, emphasis,
 * lists and task lists, quotes, code, tables and links, as on the web.
 * Spoilers show as a solid bar until tapped, as on the web. With a screen
 * reader on, **Show spoilers** below the comment reveals them instead. Raw
 * HTML is left out, as the web does; images show as links.
 */
export function CommentMarkdown({ text, selectable = false, resolveLink = safeCommentLink, onLink, textStyle }: {
  text: string;
  selectable?: boolean;
  /** Callers such as chat may restrict links to HTTP(S). */
  resolveLink?: (url: string) => string | null;
  onLink?: (url: string) => void;
  textStyle?: StyleProp<TextStyle>;
}) {
  const { t } = useTranslation();
  const md = useMarkdownStyles();
  const tree = useMemo(() => parseCommentMarkdown(text), [text]);
  const definitions = useMemo(() => commentLinkDefinitions(tree), [tree]);
  const spoilers = useMemo(() => hasSpoiler(tree), [tree]);
  const screenReader = useScreenReaderEnabled();
  const [revealed, setRevealed] = useState(false);
  const toggle = () => setRevealed((value) => !value);

  const inline = (nodes: PhrasingContent[]): ReactNode =>
    nodes.map((node, index) => <Fragment key={index}>{renderInline(node)}</Fragment>);

  const link = (url: string, children: ReactNode) => {
    const target = resolveLink(url);
    if (!target) return children;
    return (
      <Text accessibilityRole="link" onPress={() => onLink ? onLink(target) : void Linking.openURL(target).catch(() => undefined)} style={md.link}>
        {children}
      </Text>
    );
  };

  function renderInline(node: PhrasingContent): ReactNode {
    switch (node.type) {
      case "text":
        return node.value;
      case "emphasis":
        return <Text style={md.italic}>{inline(node.children)}</Text>;
      case "strong":
        return <Text style={md.bold}>{inline(node.children)}</Text>;
      case "delete":
        return <Text style={md.strike}>{inline(node.children)}</Text>;
      case "inlineCode":
        return <Text style={md.inlineCode}>{node.value}</Text>;
      case "break":
        return "\n";
      case "link":
        return link(node.url, inline(node.children));
      case "linkReference": {
        const url = definitions.get(node.identifier);
        return url ? link(url, inline(node.children)) : inline(node.children);
      }
      case "image":
        return link(node.url, t("mobileCommunity.comments.image", { name: node.alt || node.url }));
      case "imageReference": {
        const url = definitions.get(node.identifier);
        const label = t("mobileCommunity.comments.image", { name: node.alt || node.label || "" });
        return url ? link(url, label) : label;
      }
      case "footnoteReference":
        return `[${node.label ?? node.identifier}]`;
      case "spoiler":
        return revealed ? (
          <Text onPress={toggle} style={md.spoilerShown}>{inline(node.children)}</Text>
        ) : (
          <Text onPress={toggle} style={md.spoilerHidden}>{spoilerMask(node.children)}</Text>
        );
      default:
        // Raw HTML is not shown, as on the web.
        return null;
    }
  }

  const blocks = (nodes: RootContent[]): ReactNode =>
    nodes.map((node, index) => <Fragment key={index}>{renderBlock(node)}</Fragment>);

  function renderBlock(node: RootContent): ReactNode {
    switch (node.type) {
      case "paragraph":
        return <Text selectable={selectable} style={[md.body, textStyle]}>{inline(node.children)}</Text>;
      case "heading":
        return (
          <Text selectable={selectable} accessibilityRole="header" style={[md.body, textStyle, md.bold, node.depth <= 2 && md.headingLarge]}>
            {inline(node.children)}
          </Text>
        );
      case "blockquote":
        return <View style={md.quote}>{blocks(node.children)}</View>;
      case "list":
        return (
          <View style={md.list}>
            {node.children.map((item, index) => (
              <ListRow
                key={index}
                marker={listMarker(item, node.ordered ? (node.start ?? 1) + index : null)}
                styles={md}
              >
                {blocks(item.children)}
              </ListRow>
            ))}
          </View>
        );
      case "code":
        return (
          <ScrollView horizontal style={md.codeBlock} contentContainerStyle={md.codeContent}>
            <Text selectable style={md.code}>{node.value}</Text>
          </ScrollView>
        );
      case "thematicBreak":
        return <View style={md.rule} />;
      case "table":
        return <CommentTable inline={inline} selectable={selectable} styles={md} table={node} />;
      case "footnoteDefinition":
        return (
          <View style={md.listRow}>
            <Text style={md.caption}>{`[${node.label ?? node.identifier}]`}</Text>
            <View style={md.listBody}>{blocks(node.children)}</View>
          </View>
        );
      default:
        // Link definitions are used by the links above; raw HTML is not shown.
        return null;
    }
  }

  return (
    <View style={md.root}>
      {blocks(tree.children)}
      {spoilers && screenReader ? (
        <Text accessibilityRole="button" onPress={toggle} style={[md.caption, md.link]}>
          {t(revealed ? "mobileCommunity.comments.hideSpoilers" : "mobileCommunity.comments.showSpoilers")}
        </Text>
      ) : null}
    </View>
  );
}

function useScreenReaderEnabled() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isScreenReaderEnabled().then((value) => {
      if (active) setEnabled(value);
    });
    const subscription = AccessibilityInfo.addEventListener("screenReaderChanged", setEnabled);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return enabled;
}

function listMarker(item: ListItem, number: number | null) {
  if (item.checked === true) return "☑";
  if (item.checked === false) return "☐";
  return number === null ? "•" : `${number}.`;
}

function ListRow({ marker, children, styles }: { marker: string; children: ReactNode; styles: MarkdownStyles }) {
  return (
    <View style={styles.listRow}>
      <Text style={[styles.body, styles.listMarker]}>{marker}</Text>
      <View style={styles.listBody}>{children}</View>
    </View>
  );
}

function CommentTable({
  table,
  inline,
  selectable,
  styles
}: {
  table: Table;
  inline: (nodes: PhrasingContent[]) => ReactNode;
  selectable: boolean;
  styles: MarkdownStyles;
}) {
  return (
    <ScrollView horizontal>
      <View style={styles.table}>
        {table.children.map((row, rowIndex) => (
          <View key={rowIndex} style={[styles.tableRow, rowIndex > 0 && styles.tableRowDivider]}>
            {row.children.map((cell, cellIndex) => (
              <Text selectable={selectable} key={cellIndex} style={[styles.body, styles.tableCell, rowIndex === 0 && styles.bold]}>
                {inline(cell.children)}
              </Text>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

type MarkdownStyles = ReturnType<typeof useMarkdownStyles>;

function useMarkdownStyles() {
  const { colors } = useThemeColors();
  return StyleSheet.create({
    root: { gap: spacing.sm },
    body: { color: colors.text, fontSize: typography.size.body },
    caption: { color: colors.textMuted, fontSize: typography.size.caption },
    bold: { fontWeight: typography.weight.bold },
    italic: { fontStyle: "italic" },
    strike: { textDecorationLine: "line-through" },
    headingLarge: { fontSize: typography.size.action + 1 },
    link: { color: colors.accent, textDecorationLine: "underline" },
    inlineCode: { backgroundColor: colors.background, color: colors.text, fontFamily: MONO, fontSize: typography.size.caption },
    codeBlock: {
      backgroundColor: colors.background,
      borderColor: colors.border,
      borderRadius: radii.md,
      borderWidth: StyleSheet.hairlineWidth
    },
    codeContent: { padding: spacing.sm },
    code: { color: colors.text, fontFamily: MONO, fontSize: typography.size.caption },
    quote: { borderLeftColor: colors.border, borderLeftWidth: 3, gap: spacing.xs, paddingLeft: spacing.md },
    list: { gap: spacing.xs },
    listRow: { flexDirection: "row", gap: spacing.sm },
    listMarker: { minWidth: 18 },
    listBody: { flex: 1, gap: spacing.xs },
    rule: { backgroundColor: colors.border, height: StyleSheet.hairlineWidth },
    table: { borderColor: colors.border, borderRadius: radii.sm, borderWidth: StyleSheet.hairlineWidth },
    tableRow: { flexDirection: "row" },
    tableRowDivider: { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
    tableCell: { minWidth: 96, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
    spoilerHidden: { backgroundColor: colors.textMuted, color: colors.textMuted },
    spoilerShown: { backgroundColor: colors.background }
  });
}


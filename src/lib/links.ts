const linkPattern =
  /(?:\b[a-z][a-z\d+.-]*:\/\/|www\.)[^\s<]+|\bmailto:[^\s<]+|\[[^\]]+\]\([^)]+\)|[\p{L}\d._%+-]+@(?:[\p{L}\d-]+\.)+[\p{L}]{2,}|(?:^|[^\p{L}\d_@-])(?:[\p{L}\d-]+\.)+[\p{L}]{2,}(?:\/[^\s<)]*)?/iu;

export function containsLink(value: string) {
  return linkPattern.test(value);
}

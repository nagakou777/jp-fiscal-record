// 改正前・改正後の条文を比べ、変わった部分だけを返す（前後の共通部分を除く。文字単位）。
// 書き換えが複数か所に散る条文では、最初と最後の変更の間がまとめて強調される。
export function diffParts(before, after) {
  if (!before || !after) return null;
  let i = 0;
  while (i < before.length && i < after.length && before[i] === after[i]) i++;
  let j = 0;
  while (j < before.length - i && j < after.length - i && before[before.length - 1 - j] === after[after.length - 1 - j]) j++;
  return {
    head: before.slice(0, i),
    removed: before.slice(i, before.length - j),
    added: after.slice(i, after.length - j),
    tail: before.slice(before.length - j),
  };
}

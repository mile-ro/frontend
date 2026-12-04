/** className 합치기: 빈 값은 빼요 */
export const cx = (...names: Array<string | false | null | undefined>) => names.filter(Boolean).join(" ");

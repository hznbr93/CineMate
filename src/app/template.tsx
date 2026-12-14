/** 每次換頁重新掛載，播放淡入動畫 */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}

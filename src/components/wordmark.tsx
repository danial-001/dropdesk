import Image from 'next/image';

export function Wordmark({ light = false }: { light?: boolean }) {
  return (
    <span className={light ? 'wordmark wordmark-light' : 'wordmark'} role="img" aria-label="DropDesk">
      <Image src={light ? '/brand/mark-light.svg' : '/brand/mark.svg'} alt="" width={44} height={44} />
      <span aria-hidden="true">drop<span>desk</span></span>
    </span>
  );
}

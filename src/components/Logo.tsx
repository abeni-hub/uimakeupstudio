import Image from 'next/image';
import mark from '../../public/images/logo/mark.png';

/** The studio's crescent emblem. Decorative: name the studio on the link or heading around it. */
export function Logo({ className, preload }: { className?: string; preload?: boolean }) {
  return <Image src={mark} alt="" sizes="96px" quality={85} preload={preload} className={className} />;
}

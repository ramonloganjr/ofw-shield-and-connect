import { getCurrentYear } from '@/utils';

export const Footer = () => {
  return (
    <footer className="footer">
      <p>© {getCurrentYear()} OFW Shield & Connect</p>
    </footer>
  );
};

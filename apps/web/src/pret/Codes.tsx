import { Fragment } from 'react';

/** Des identifiants à la suite, jamais coupés en fin de ligne (design system, Rédaction). */
export function Codes({
  codes,
  separator = ' · ',
}: {
  codes: readonly string[];
  separator?: string;
}) {
  return (
    <>
      {codes.map((code, i) => (
        <Fragment key={code}>
          {i > 0 && separator}
          <span className="insecable">{code}</span>
        </Fragment>
      ))}
    </>
  );
}

import styled from "@emotion/styled";
import { Link } from "react-router";

export const Console = styled.div`
  --admin-gutter: clamp(1rem, 5vw, 3rem);
  min-height: 100%;
  background: ${({ theme }) => theme.neutral[50]};
  color: ${({ theme }) => theme.neutral[900]};

  a:focus-visible,
  button:focus-visible,
  summary:focus-visible,
  [tabindex]:focus-visible {
    outline: 2px solid ${({ theme }) => theme.sub.accent[700]};
    outline-offset: 3px;
  }
`;

export const Header = styled.header`
  background: ${({ theme }) => theme.neutral[0]};
  border-bottom: 1px solid ${({ theme }) => theme.neutral[200]};

  > div {
    width: min(100%, 72rem);
    min-height: 4.375rem;
    margin-inline: auto;
    padding-inline: var(--admin-gutter);
    display: flex;
    align-items: center;
  }
`;

export const Brand = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 0.625rem;
  color: ${({ theme }) => theme.primary};
  ${({ theme }) => theme.text.heading04};

  svg {
    width: 1.625rem;
    height: 1.625rem;
    flex: none;
  }
`;

export const Content = styled.main`
  width: min(100%, 72rem);
  margin-inline: auto;
  padding: 1rem var(--admin-gutter) 4rem;

  h1 {
    ${({ theme }) => theme.text.heading02};
    margin-block: 1.75rem 1rem;
    overflow-wrap: anywhere;
  }

  .back-link {
    display: inline-block;
    margin-top: 1.5rem;
    color: ${({ theme }) => theme.sub.accent[700]};
    ${({ theme }) => theme.text.caption02};
  }

  .back-link + h1 {
    margin-top: 0.375rem;
  }

  a:hover {
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
`;

export const Tabs = styled.nav`
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.25rem;
  border-bottom: 1px solid ${({ theme }) => theme.neutral[200]};

  h1 + & {
    margin-bottom: 1rem;
  }

  a {
    padding: 0.75rem 0.375rem;
    border-bottom: 2px solid transparent;
    color: ${({ theme }) => theme.neutral[700]};
  }

  a:is(.active, [aria-current="page"]) {
    border-color: ${({ theme }) => theme.primary};
    color: ${({ theme }) => theme.neutral[900]};
    font-weight: 600;
  }
`;

export const Panel = styled.section`
  padding: 1.125rem 1.25rem;
  background: ${({ theme }) => theme.neutral[0]};
  border: 1px solid ${({ theme }) => theme.neutral[200]};
  border-radius: 0.75rem;

  > p + a,
  > p + button {
    margin-top: 0.75rem;
  }

  a {
    display: inline-block;
    color: ${({ theme }) => theme.sub.accent[700]};
  }
`;

export const TableFrame = styled.div`
  overflow-x: auto;
  background: ${({ theme }) => theme.neutral[0]};
  border: 1px solid ${({ theme }) => theme.neutral[200]};
  border-radius: 0.75rem;

  table {
    width: 100%;
    border-collapse: collapse;
    text-align: start;
    font-variant-numeric: tabular-nums;
    ${({ theme }) => theme.text.caption02};
  }

  th,
  td {
    text-align: start;
    padding: 0.625rem 1rem;
    white-space: nowrap;
  }

  th:first-child,
  td:first-child {
    width: 38%;
  }

  thead {
    color: ${({ theme }) => theme.neutral[700]};
    background: ${({ theme }) => theme.neutral[100]};
  }

  thead th {
    font-weight: 600;
  }

  tbody tr {
    border-top: 1px solid ${({ theme }) => theme.neutral[200]};
  }

  tbody tr:hover,
  tbody tr:focus-within {
    background: ${({ theme }) => theme.neutral[50]};
  }

  tbody th {
    font-weight: 600;
  }

  tbody th a {
    display: block;
    min-width: 5rem;
    max-width: 23rem;
    white-space: normal;
    overflow-wrap: anywhere;
  }

  td time {
    color: ${({ theme }) => theme.neutral[700]};
  }

  > p {
    padding: 1.25rem;
    color: ${({ theme }) => theme.neutral[700]};
  }

  @media (max-width: 40rem) {
    th,
    td {
      padding-inline: 0.375rem;
    }

    th:first-child,
    td:first-child {
      width: auto;
    }

    thead th {
      white-space: normal;
    }

    tbody th a {
      min-width: 2.5rem;
    }
  }
`;

export const SortButton = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  text-align: start;

  span {
    color: ${({ theme }) => theme.neutral[600]};
    min-width: 0.75rem;
  }

  [aria-sort] & span {
    color: ${({ theme }) => theme.sub.accent[700]};
  }

  &:hover {
    color: ${({ theme }) => theme.neutral[900]};
  }
`;

export const Pagination = styled.nav`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  margin-top: 1rem;
  ${({ theme }) => theme.text.caption02};
`;

export const OwnerBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  border-radius: 0.375rem;
  padding: 0.125rem 0.5rem;
  background: ${({ theme }) => theme.neutral[100]};
  color: ${({ theme }) => theme.sub.caution[700]};
  font-weight: 600;

  span {
    font-size: 1rem;
    line-height: 1;
  }
`;

export const RecordingList = styled.ul`
  overflow: hidden;
  background: ${({ theme }) => theme.neutral[0]};
  border: 1px solid ${({ theme }) => theme.neutral[200]};
  border-radius: 0.75rem;

  li + li {
    border-top: 1px solid ${({ theme }) => theme.neutral[200]};
  }

  a {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    padding: 0.875rem 1rem;
    overflow-wrap: anywhere;
  }

  a:focus-visible {
    outline-offset: -3px;
  }

  a:hover,
  a:focus-within {
    background: ${({ theme }) => theme.neutral[50]};
  }

  small {
    display: block;
    margin-top: 0.125rem;
    color: ${({ theme }) => theme.neutral[700]};
    ${({ theme }) => theme.text.caption02};
  }

  svg {
    flex: none;
    width: 1rem;
    height: 1rem;
    color: ${({ theme }) => theme.neutral[600]};
  }
`;

export const DetailInfo = styled.dl`
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem 2rem;
  margin: 0 0 1.25rem;
  overflow-wrap: anywhere;

  dt {
    color: ${({ theme }) => theme.neutral[700]};
    ${({ theme }) => theme.text.caption02};
  }

  dd {
    margin: 0.25rem 0 0;
  }

  a {
    color: ${({ theme }) => theme.sub.accent[700]};
  }
`;

export const AudioPanel = styled(Panel)`
  margin-bottom: 1rem;

  h2 {
    ${({ theme }) => theme.text.heading04};
    margin-bottom: 0.625rem;
  }

  audio {
    display: block;
    width: min(100%, 32rem);
  }

  [role="alert"] {
    margin-top: 0.75rem;
  }
`;

export const Disclosure = styled.details`
  margin-bottom: 0.75rem;
  background: ${({ theme }) => theme.neutral[0]};
  border: 1px solid ${({ theme }) => theme.neutral[200]};
  border-radius: 0.75rem;

  summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    list-style: none;
    cursor: pointer;
    padding: 0.875rem 1.25rem;
    border-radius: inherit;
    ${({ theme }) => theme.text.label01};
  }

  summary::-webkit-details-marker {
    display: none;
  }

  summary svg {
    width: 1rem;
    height: 1rem;
    color: ${({ theme }) => theme.neutral[600]};
  }

  &[open] summary svg {
    transform: rotate(180deg);
  }

  > div {
    padding: 1rem 1.25rem 1.25rem;
    border-top: 1px solid ${({ theme }) => theme.neutral[200]};
  }

  p {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .status {
    color: ${({ theme }) => theme.neutral[700]};
    ${({ theme }) => theme.text.caption02};
  }

  article {
    padding: 1rem;
    margin-top: 0.625rem;
    background: ${({ theme }) => theme.neutral[50]};
    border-radius: 0.5rem;
  }

  article h2 {
    ${({ theme }) => theme.text.label01};
    margin-bottom: 0.5rem;
  }
`;

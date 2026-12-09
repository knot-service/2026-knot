import styled from "@emotion/styled";

export const Console = styled.main`
  width: min(100%, 64rem);
  margin-inline: auto;
  padding: clamp(1rem, 4vw, 3rem);
  color: #202623;
  font-family: inherit;
  header,
  section {
    margin-bottom: 2rem;
  }
  h1 {
    font-size: clamp(1.55rem, 4vw, 2rem);
    margin-block: 1.5rem;
    font-weight: 700;
  }
  h2 {
    font-size: 1.12rem;
    font-weight: 650;
    margin-block: 1rem;
  }
  nav {
    display: flex;
    flex-wrap: wrap;
    gap: 1.2rem;
    align-items: center;
    margin-block: 1rem;
  }
  a {
    color: #286345;
    text-underline-offset: 0.25em;
  }
  a[aria-current="page"] {
    color: #202623;
    font-weight: 700;
  }
  ul {
    list-style: none;
    padding: 0;
  }
  li {
    padding: 1rem 0;
    border-bottom: 1px solid #dce3dc;
  }
  li small,
  dt {
    display: block;
    color: #526258;
    margin-block: 0.35rem;
  }
  article {
    background: #f6f8f5;
    border-radius: 0.75rem;
    padding: 1rem;
    margin-bottom: 1rem;
  }
  article p {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    line-height: 1.6;
  }
  audio {
    max-width: 100%;
    width: 28rem;
  }
`;

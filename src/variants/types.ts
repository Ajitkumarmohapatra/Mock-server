export interface Variant {
  id: string;
  label: string;
  status: number;
  body: unknown;
  expect: string;
}

export interface EndpointVariants {
  module: string;
  method: 'GET' | 'POST';
  path: string;
  title: string;
  variants: Variant[];
}

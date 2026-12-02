export const products = {
  employment: 'Employment history',
  income: 'Income and employment',
  deposit_switch: 'Direct deposit switch',
  pll: 'Paycheck Linked Loan',
  admin: 'Employee directory',
  insurance: 'Insurance',
  transactions: 'Transactions',
  assets: 'Assets',
} as const;

export type Product = keyof typeof products;

export type ProductSettings = {
  productType: Product;
  mappingId: string;
  providerId: string;
  depositValue: string;
  depositType: string;
  routingNumber: string;
  accountNumber: string;
  bankName: string;
  bankAddress: string;
  accountType: 'checking';
};

export class TruvApiError extends Error {
  readonly statusCode: number;
  readonly body: string;

  constructor(statusCode: number, body: string) {
    super(`HTTP ${statusCode}: ${body}`);
    this.statusCode = statusCode;
    this.body = body;
  }
}

const formatCredential = (value: string): string => {
  const dashIndex = value.indexOf('-');
  const visibleLength = dashIndex >= 0 ? dashIndex + 5 : 4;
  return `"${value.slice(0, visibleLength)}***"`;
};

// WARNING: demo only. Never put Truv API keys (client ID, access secret) in a mobile app
// or ask users to enter them: anyone can extract them from the app and use your account.
// Keep the keys on your backend: it creates users and bridge tokens, the app only gets a bridge token.
export class TruvApiClient {
  private readonly baseUrl: string;
  private readonly clientId: string;
  private readonly apiKey: string;
  private readonly log: (message: string) => void;

  constructor(
    baseUrl: string,
    clientId: string,
    apiKey: string,
    log: (message: string) => void,
  ) {
    this.baseUrl = baseUrl;
    this.clientId = clientId;
    this.apiKey = apiKey;
    this.log = log;
  }

  async request<T>(
    method: 'GET' | 'POST',
    path: string,
    body?: string,
  ): Promise<T> {
    this.log(
      `Starting request ${this.baseUrl}${path} with clientId ${formatCredential(
        this.clientId,
      )} and secret ${formatCredential(this.apiKey)}, body: ${body ?? 'null'}`,
    );
    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Access-Client-Id': this.clientId,
        'X-Access-Secret': this.apiKey,
      },
      body,
    });

    if (!response.ok) {
      throw new TruvApiError(response.status, await response.text());
    }

    return response.json();
  }

  async createUser(userId: string) {
    const response = await this.request<{
      id: string;
      error?: {message: string};
    }>('POST', '/v1/users/', JSON.stringify({external_user_id: userId}));

    if (response.error) {
      throw new Error(response.error.message);
    }

    return response.id;
  }

  async getBridgeToken(userId: string, productSettings: ProductSettings) {
    const response = await this.request<{bridge_token: string}>(
      'POST',
      `/v1/users/${userId}/tokens/`,
      JSON.stringify({
        product_type: productSettings.productType,
        provider_id: productSettings.providerId || undefined,
        company_mapping_id: productSettings.mappingId || undefined,
        account:
          productSettings.productType === 'deposit_switch' ||
          productSettings.productType === 'pll'
            ? {
                account_number: productSettings.accountNumber,
                account_type: productSettings.accountType,
                bank_name: productSettings.bankName,
                routing_number: productSettings.routingNumber,
                deposit_value: productSettings.depositValue
                  ? productSettings.depositValue
                  : undefined,
                deposit_type: productSettings.depositType,
              }
            : undefined,
      }),
    );

    return response.bridge_token;
  }
}

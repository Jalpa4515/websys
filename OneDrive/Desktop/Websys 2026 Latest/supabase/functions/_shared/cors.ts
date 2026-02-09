// Shared CORS configuration for edge functions
// Restricts origins to prevent CSRF-like attacks

// Get allowed origins from environment or use defaults
const getAllowedOrigins = (): string[] => {
  const envOrigin = Deno.env.get('ALLOWED_ORIGIN');
  const origins: string[] = [];
  
  if (envOrigin) {
    // Support comma-separated origins
    origins.push(...envOrigin.split(',').map(o => o.trim()));
  }
  
  // Add Lovable preview/published domains
  origins.push(
    'https://websysinnovura.lovable.app',
    'https://id-preview--faddc69f-9445-4758-a428-1966f405060e.lovable.app'
  );
  
  // Development origins (only in non-production or when explicitly allowed)
  if (Deno.env.get('ALLOW_DEV_ORIGINS') === 'true') {
    origins.push('http://localhost:5173', 'http://localhost:3000');
  }
  
  return origins;
};

export const getCorsHeaders = (req: Request): Record<string, string> => {
  const origin = req.headers.get('Origin') || '';
  const allowedOrigins = getAllowedOrigins();
  
  // Check if origin is in allowed list
  const isAllowed = allowedOrigins.some(allowed => {
    if (allowed.includes('*')) {
      // Handle wildcard subdomains (e.g., *.lovable.app)
      const pattern = allowed.replace('*', '.*');
      return new RegExp(`^${pattern}$`).test(origin);
    }
    return allowed === origin;
  });
  
  return {
    'Access-Control-Allow-Origin': isAllowed ? origin : '',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Credentials': 'true',
  };
};

export const handleCorsPreflightRequest = (req: Request): Response => {
  return new Response(null, { 
    status: 204,
    headers: getCorsHeaders(req) 
  });
};

/**
 * Resource Service
 * Requirements: 3.1 - Country-specific labor rights and resources
 * Requirements: 3.2 - Resource search functionality
 * Requirements: 3.5 - Step-by-step guides
 */

import {
  Resource,
  LaborRight,
  Helpline,
  Embassy,
  Guide,
  FAQ,
  IBaseResource,
  ILaborRight,
  IHelpline,
  IEmbassy,
  IGuide,
  IFAQ,
  ResourceType,
  ContentLanguage,
} from '../models/resource.model';

/**
 * Country Resources Response
 * Requirements: 3.1 - Display labor rights, contract guidelines, and verified helplines
 */
export interface CountryResources {
  countryCode: string;
  laborRights: ILaborRight[];
  helplines: IHelpline[];
  embassies: IEmbassy[];
  guides: IGuide[];
  faqs: IFAQ[];
  lastUpdated: Date;
}

/**
 * Search Filters
 */
export interface ResourceFilters {
  type?: ResourceType | ResourceType[];
  language?: ContentLanguage;
  tags?: string[];
  category?: string;
  isActive?: boolean;
}

/**
 * Search Results
 */
export interface SearchResults {
  resources: IBaseResource[];
  total: number;
  page: number;
  pageSize: number;
  query: string;
}

/**
 * Pagination Options
 */
export interface PaginationOptions {
  page?: number;
  pageSize?: number;
}


/**
 * Resource Service Class
 */
class ResourceService {
  /**
   * Get all resources for a specific country
   * Requirements: 3.1 - Display labor rights, contract guidelines, and verified helplines specific to that country
   * 
   * @param countryCode - ISO country code (e.g., 'PH', 'AE', 'SA')
   * @param language - Optional language filter
   * @returns CountryResources object with all resource types
   */
  async getCountryResources(
    countryCode: string,
    language?: ContentLanguage
  ): Promise<CountryResources> {
    const normalizedCountryCode = countryCode.toUpperCase();
    
    // Build base query
    const baseQuery: Record<string, unknown> = {
      countryCode: normalizedCountryCode,
      isActive: true,
    };

    // Add language filter if specified
    if (language) {
      baseQuery.language = language;
    }

    // Fetch all resource types in parallel
    const [laborRights, helplines, embassies, guides, faqs] = await Promise.all([
      LaborRight.find({ ...baseQuery, type: 'labor_right' })
        .sort({ priority: -1, lastUpdated: -1 })
        .lean().exec() as unknown as Promise<ILaborRight[]>,
      Helpline.find({ ...baseQuery, type: 'helpline' })
        .sort({ priority: -1, lastUpdated: -1 })
        .lean().exec() as unknown as Promise<IHelpline[]>,
      Embassy.find({ ...baseQuery, type: 'embassy' })
        .sort({ priority: -1, lastUpdated: -1 })
        .lean().exec() as unknown as Promise<IEmbassy[]>,
      Guide.find({ ...baseQuery, type: 'guide' })
        .sort({ priority: -1, lastUpdated: -1 })
        .lean().exec() as unknown as Promise<IGuide[]>,
      FAQ.find({ ...baseQuery, type: 'faq' })
        .sort({ priority: -1, lastUpdated: -1 })
        .lean().exec() as unknown as Promise<IFAQ[]>,
    ]);

    // Find the most recent update across all resources
    const allResources = [...laborRights, ...helplines, ...embassies, ...guides, ...faqs];
    const lastUpdated = allResources.length > 0
      ? new Date(Math.max(...allResources.map(r => new Date(r.lastUpdated).getTime())))
      : new Date();

    return {
      countryCode: normalizedCountryCode,
      laborRights,
      helplines,
      embassies,
      guides,
      faqs,
      lastUpdated,
    };
  }

  /**
   * Get resources by country code (simplified version)
   * Requirements: 3.1 - Filter resources by country code
   * 
   * @param countryCode - ISO country code
   * @param filters - Optional filters
   * @returns Array of resources
   */
  async getResourcesByCountry(
    countryCode: string,
    filters: ResourceFilters = {}
  ): Promise<IBaseResource[]> {
    const normalizedCountryCode = countryCode.toUpperCase();
    
    const query: Record<string, unknown> = {
      countryCode: normalizedCountryCode,
      isActive: filters.isActive !== undefined ? filters.isActive : true,
    };

    if (filters.type) {
      query.type = Array.isArray(filters.type) ? { $in: filters.type } : filters.type;
    }

    if (filters.language) {
      query.language = filters.language;
    }

    if (filters.tags && filters.tags.length > 0) {
      query.tags = { $in: filters.tags };
    }

    if (filters.category) {
      query.category = filters.category;
    }

    const resources = await Resource.find(query)
      .sort({ priority: -1, lastUpdated: -1 })
      .lean();

    return resources as any;
  }

  /**
   * Search resources using full-text search
   * Requirements: 3.2 - Return relevant results from the knowledge base within 2 seconds
   * 
   * @param query - Search query string
   * @param countryCode - Optional country code filter
   * @param filters - Optional additional filters
   * @param pagination - Pagination options
   * @returns SearchResults with matching resources
   */
  async searchResources(
    query: string,
    countryCode?: string,
    filters: ResourceFilters = {},
    pagination: PaginationOptions = {}
  ): Promise<SearchResults> {
    const { page = 1, pageSize = 20 } = pagination;
    const skip = (page - 1) * pageSize;

    // Build search query
    const searchQuery: Record<string, unknown> = {
      $text: { $search: query },
      isActive: filters.isActive !== undefined ? filters.isActive : true,
    };

    if (countryCode) {
      searchQuery.countryCode = countryCode.toUpperCase();
    }

    if (filters.type) {
      searchQuery.type = Array.isArray(filters.type) ? { $in: filters.type } : filters.type;
    }

    if (filters.language) {
      searchQuery.language = filters.language;
    }

    if (filters.tags && filters.tags.length > 0) {
      searchQuery.tags = { $in: filters.tags };
    }

    // Execute search with text score sorting
    const [resources, total] = await Promise.all([
      Resource.find(searchQuery, { score: { $meta: 'textScore' } })
        .sort({ score: { $meta: 'textScore' }, priority: -1 })
        .skip(skip)
        .limit(pageSize)
        .lean(),
      Resource.countDocuments(searchQuery),
    ]);

    return {
      resources: resources as any,
      total,
      page,
      pageSize,
      query,
    };
  }

  /**
   * Get a specific guide by ID
   * Requirements: 3.5 - Present sequential instructions
   * 
   * @param guideId - Guide document ID
   * @returns Guide with steps or null
   */
  async getGuide(guideId: string): Promise<IGuide | null> {
    const guide = await Guide.findOne({
      _id: guideId,
      type: 'guide',
      isActive: true,
    }).lean();

    return guide as IGuide | null;
  }

  /**
   * Get guides by category
   * Requirements: 3.5 - Step-by-step guides for reporting abuse, illegal recruitment, etc.
   * 
   * @param category - Guide category
   * @param countryCode - Optional country code filter
   * @param language - Optional language filter
   * @returns Array of guides
   */
  async getGuidesByCategory(
    category: string,
    countryCode?: string,
    language?: ContentLanguage
  ): Promise<IGuide[]> {
    const query: Record<string, unknown> = {
      type: 'guide',
      category,
      isActive: true,
    };

    if (countryCode) {
      query.countryCode = countryCode.toUpperCase();
    }

    if (language) {
      query.language = language;
    }

    const guides = await Guide.find(query)
      .sort({ priority: -1, lastUpdated: -1 })
      .lean();

    return guides as any;
  }

  /**
   * Get helplines by service type
   * 
   * @param serviceType - Type of helpline service
   * @param countryCode - Country code filter
   * @returns Array of helplines
   */
  async getHelplinesByServiceType(
    serviceType: string,
    countryCode: string
  ): Promise<IHelpline[]> {
    const helplines = await Helpline.find({
      type: 'helpline',
      serviceType,
      countryCode: countryCode.toUpperCase(),
      isActive: true,
    })
      .sort({ priority: -1 })
      .lean();

    return helplines as any;
  }

  /**
   * Get embassy information for a country
   * 
   * @param countryCode - Country code
   * @returns Array of embassies
   */
  async getEmbassies(countryCode: string): Promise<IEmbassy[]> {
    const embassies = await Embassy.find({
      type: 'embassy',
      countryCode: countryCode.toUpperCase(),
      isActive: true,
    })
      .sort({ priority: -1 })
      .lean();

    return embassies as any;
  }

  /**
   * Get labor rights by category
   * 
   * @param category - Labor right category
   * @param countryCode - Country code filter
   * @returns Array of labor rights
   */
  async getLaborRightsByCategory(
    category: string,
    countryCode: string
  ): Promise<ILaborRight[]> {
    const laborRights = await LaborRight.find({
      type: 'labor_right',
      category,
      countryCode: countryCode.toUpperCase(),
      isActive: true,
    })
      .sort({ priority: -1, lastUpdated: -1 })
      .lean();

    return laborRights as any;
  }

  /**
   * Get FAQs for a country
   * 
   * @param countryCode - Country code
   * @param category - Optional category filter
   * @returns Array of FAQs
   */
  async getFAQs(countryCode: string, category?: string): Promise<IFAQ[]> {
    const query: Record<string, unknown> = {
      type: 'faq',
      countryCode: countryCode.toUpperCase(),
      isActive: true,
    };

    if (category) {
      query.category = category;
    }

    const faqs = await FAQ.find(query)
      .sort({ priority: -1 })
      .lean();

    return faqs as any;
  }

  /**
   * Get a single resource by ID
   * 
   * @param resourceId - Resource document ID
   * @returns Resource or null
   */
  async getResourceById(resourceId: string): Promise<IBaseResource | null> {
    const resource = await Resource.findOne({
      _id: resourceId,
      isActive: true,
    }).lean();

    return resource as IBaseResource | null;
  }

  /**
   * Get resources by tags
   * 
   * @param tags - Array of tags to match
   * @param countryCode - Optional country code filter
   * @returns Array of resources
   */
  async getResourcesByTags(
    tags: string[],
    countryCode?: string
  ): Promise<IBaseResource[]> {
    const query: Record<string, unknown> = {
      tags: { $in: tags },
      isActive: true,
    };

    if (countryCode) {
      query.countryCode = countryCode.toUpperCase();
    }

    const resources = await Resource.find(query)
      .sort({ priority: -1, lastUpdated: -1 })
      .lean();

    return resources as any;
  }
}

// Export singleton instance
export const resourceService = new ResourceService();
export default resourceService;

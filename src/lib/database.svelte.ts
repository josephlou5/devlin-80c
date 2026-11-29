import {
  createEntity as apiCreateEntity,
  deleteEntity as apiDeleteEntity,
  updateEntity as apiUpdateEntity,
  fetchDatabase,
} from "$lib/api";
import type {
  CreateEntityRequest,
  CreateEntityResponse,
  DeleteEntityRequest,
  DeleteEntityResponse,
  FreezerDatabase,
  UpdateEntityRequest,
  UpdateEntityResponse,
} from "$lib/types";

class DatabaseStore {
  data = $state<FreezerDatabase | null>(null);
  isLoading = $state(false);
  errorMessage = $state<string | null>(null);
  private hasAttemptedLoad = false;

  async load(): Promise<void> {
    this.hasAttemptedLoad = true;
    this.isLoading = true;
    this.errorMessage = null;
    try {
      this.data = await fetchDatabase();
    } catch (error) {
      this.errorMessage =
        error instanceof Error
          ? error.message
          : String(error ?? "Unknown error");
    } finally {
      this.isLoading = false;
    }
  }

  ensureLoaded(): void {
    if (!this.hasAttemptedLoad && !this.isLoading) {
      void this.load();
    }
  }

  async createEntity(
    request: CreateEntityRequest
  ): Promise<CreateEntityResponse> {
    const response = await apiCreateEntity(request);
    this.data = response.database;
    return response;
  }

  async updateEntity(
    request: UpdateEntityRequest
  ): Promise<UpdateEntityResponse> {
    const response = await apiUpdateEntity(request);
    this.data = response.database;
    return response;
  }

  async deleteEntity(
    request: DeleteEntityRequest
  ): Promise<DeleteEntityResponse> {
    const response = await apiDeleteEntity(request);
    this.data = response.database;
    return response;
  }
}

export const db = new DatabaseStore();

// The guide leaves this application-owned service to the reader.
export class UsersService {
  private readonly users = new Map<string, { readonly id: string; readonly name: string }>();

  create(name: string) {
    const user = { id: String(this.users.size + 1), name };
    this.users.set(user.id, user);
    return user;
  }

  findById(id: string) {
    return this.users.get(id);
  }
}
